import { summarize } from "./overview";
import { compatible, allowed, templates } from "./catalog";
import "reflect-metadata";
import {
  Module,
  Controller,
  Get,
  Post,
  Put,
  ForbiddenException,
  Headers,
  Body,
  Param,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { createClient } from "@supabase/supabase-js";
import { PrismaClient, Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import helmet from "helmet";
import { z } from "zod";
const env = z
  .object({
    WEB_ORIGIN: z.url(),
    SUPABASE_URL: z.url(),
    SUPABASE_PUBLISHABLE_KEY: z.string().min(10),
    DATABASE_URL: z.string().min(1),
  })
  .parse(process.env);
const auth = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const db = new PrismaClient();
const label = z.string().trim().min(1).max(70);
const field = z.object({
  name: label,
  type: z.enum(["text", "number", "date"]),
  required: z.boolean(),
});
const unique = (a: { name: string }[]) =>
  new Set(a.map((x) => x.name.toLowerCase())).size === a.length;
const modules = z
  .array(
    z.object({
      name: label,
      calculate: z.boolean().optional(),
      enabled: z.boolean().optional(),
      add: z.boolean().optional(),
      edit: z.boolean().optional(),
      fields: z.array(field).min(1).max(30).refine(unique),
    }),
  )
  .max(20)
  .refine(unique);

const activeModules = modules.refine((ms) =>
  ms.some((m) => m.enabled !== false),
);
const draft = z.object({
  step: z.number().int().min(0).max(4),
  name: label,
  category: z.string().refine((c) => Object.hasOwn(templates, c)),
  details: z.object({
    ownerName: label,
    phone: z.string().max(40),
    country: label,
    currency: z.string().regex(/^[A-Z]{3}$/),
    address: z.string().max(250),
    contact: z.string().max(100),
    logo: z
      .string()
      .max(60000)
      .regex(/^(data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+)?$/),
  }),
  modules,
});
const submission = z.object({
  revision: z.number().int().nonnegative(),
  draft,
});
async function lock(tx: Prisma.TransactionClient, owner: string) {
  await tx.profile.upsert({
    where: { owner },
    create: { owner },
    update: { revision: { increment: 0 } },
  });
  return tx.profile.findUniqueOrThrow({ where: { owner } });
}
function parse<T>(s: z.ZodType<T>, v: unknown) {
  const r = s.safeParse(v);
  if (!r.success)
    throw new BadRequestException("Check field values and duplicate names");
  return r.data;
}
async function scoped<T>(
  token: string,
  fn: (tx: Prisma.TransactionClient, owner: string) => Promise<T>,
) {
  if (!token?.startsWith("Bearer ")) throw new UnauthorizedException();
  const { data, error } = await auth.auth.getUser(token.slice(7));
  if (error || !data.user?.email_confirmed_at)
    throw new UnauthorizedException();
  const owner = data.user.id;
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.actor',${owner},true)`;
    return fn(tx, owner);
  });
}
@Controller()
class Api {
  @Get("health") health() {
    return { ok: true };
  }
  @Get("spaces") list(@Headers("authorization") t: string) {
    return scoped(t, (tx, owner) =>
      tx.workspace.findMany({ where: { owner }, orderBy: { name: "asc" } }),
    );
  }

  @Get("onboarding") load(@Headers("authorization") t: string) {
    return scoped(t, async (tx, owner) => {
      const profile = await tx.profile.findUnique({ where: { owner } });
      const spaces = await tx.workspace.findMany({
        where: { owner },
        orderBy: { name: "asc" },
      });
      return {
        spaces,
        draft: profile?.draft,
        revision: profile?.revision ?? 0,
      };
    });
  }
  @Put("onboarding/draft") store(
    @Headers("authorization") t: string,
    @Body() b: unknown,
  ) {
    const input = parse(submission, b);
    return scoped(t, async (tx, owner) => {
      const profile = await lock(tx, owner);
      if (
        profile.revision !== input.revision ||
        (await tx.workspace.count({ where: { owner } }))
      )
        throw new ConflictException("Setup changed. Reload to continue.");
      return tx.profile.update({
        where: { owner },
        data: { draft: input.draft, revision: { increment: 1 } },
        select: { revision: true },
      });
    });
  }
  @Post("onboarding/complete") complete(
    @Headers("authorization") t: string,
    @Body() b: unknown,
  ) {
    const { draft: d, revision } = parse(submission, b);
    return scoped(t, async (tx, owner) => {
      const profile = await lock(tx, owner);
      if (profile.primaryId)
        return tx.workspace.findFirstOrThrow({
          where: { owner, id: profile.primaryId },
        });
      if (
        d.step !== 4 ||
        revision !== profile.revision ||
        (await tx.workspace.count({ where: { owner } }))
      )
        throw new ConflictException("Reload before completing setup");
      const space = await tx.workspace.create({
        data: {
          owner,
          id: randomUUID(),
          name: d.name,
          category: d.category,
          details: d.details,
          modules: parse(activeModules, d.modules),
        },
      });
      await tx.profile.update({
        where: { owner },
        data: { primaryId: space.id, draft: {}, revision: { increment: 1 } },
      });
      return space;
    });
  }
  @Post("spaces/:id/settings") settings(
    @Headers("authorization") t: string,
    @Param("id") id: string,
    @Body() b: unknown,
  ) {
    const input = parse(
      z.object({ before: modules, modules: activeModules }),
      b,
    );
    if (!compatible(input.before, input.modules))
      throw new BadRequestException(
        "Keep existing fields and collections in order",
      );
    return scoped(t, async (tx, owner) => {
      const where = { owner, id: parse(z.uuid(), id) };
      const changed = await tx.workspace.updateMany({
        where: { ...where, modules: { equals: input.before } },
        data: { modules: input.modules },
      });
      if (!changed.count)
        throw new ConflictException("Settings changed. Reload before editing.");
      return tx.workspace.findFirstOrThrow({ where });
    });
  }
  @Post("spaces/:id/fields") add(
    @Headers("authorization") t: string,
    @Param("id") id: string,
    @Body() b: unknown,
  ) {
    const input = parse(z.object({ module: label, field }), b);
    return scoped(t, async (tx, owner) => {
      const w = await tx.workspace.findFirst({
        where: { owner, id: parse(z.uuid(), id) },
      });
      if (!w) throw new NotFoundException();
      const m = parse(modules, w.modules),
        target = m.find((x) => x.name === input.module);
      if (!target || target.enabled === false) throw new ForbiddenException();
      target.fields.push(input.field);
      const result = await tx.workspace.updateMany({
        where: { id, owner, modules: { equals: w.modules! } },
        data: { modules: parse(modules, m) },
      });
      if (!result.count) throw new ConflictException("Reload before editing");
      return { ...w, modules: m };
    });
  }

  @Get("spaces/:id/overview/:today")
  overview(
    @Headers("authorization") t: string,
    @Param("id") id: string,
    @Param("today") day: string,
  ) {
    const today = parse(z.iso.date(), day);
    return scoped(t, async (tx, owner) => {
      const space = await tx.workspace.findFirst({
        where: { owner, id: parse(z.uuid(), id) },
      });
      if (!space) throw new NotFoundException();
      const enabled = parse(modules, space.modules).filter((m) =>
        allowed(m, "view"),
      );
      const rows = await tx.entry.findMany({
        where: {
          workspace: id,
          parent: { owner },
          module: { in: enabled.map((m) => m.name) },
        },
        select: { module: true, fields: true },
        orderBy: { created: "desc" },
      });
      const groups = new Map<string, unknown[][]>();
      for (const m of enabled) groups.set(m.name, []);
      for (const r of rows) groups.get(r.module)?.push(r.fields as unknown[]);
      return enabled.map((m) => summarize(m, groups.get(m.name)!, today));
    });
  }
  @Get("spaces/:id/:module") entries(
    @Headers("authorization") t: string,
    @Param("id") id: string,
    @Param("module") module: string,
  ) {
    return scoped(t, async (tx, owner) => {
      const w = await tx.workspace.findFirst({
        where: { owner, id: parse(z.uuid(), id) },
      });
      if (
        !w ||
        !allowed(
          parse(modules, w.modules).find((m) => m.name === module),
          "view",
        )
      )
        throw new ForbiddenException();
      return tx.entry.findMany({
        where: { workspace: parse(z.uuid(), id), module, parent: { owner } },
        orderBy: { created: "desc" },
        take: 100,
      });
    });
  }
  @Post("spaces/:id/records") save(
    @Headers("authorization") t: string,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const input = parse(
      z.object({
        recordId: z.uuid().optional(),
        module: label,
        fields: z.array(z.string().trim().max(500)),
      }),
      body,
    );
    return scoped(t, async (tx, owner) => {
      const w = await tx.workspace.findFirst({
        where: { owner, id: parse(z.uuid(), id) },
      });
      if (!w) throw new NotFoundException();
      const m = parse(modules, w.modules).find((x) => x.name === input.module);
      if (!allowed(m, input.recordId ? "edit" : "add"))
        throw new ForbiddenException();
      if (!m || m.fields.length !== input.fields.length)
        throw new BadRequestException("Reload the form");
      const fields = m.fields.map((f, i) => {
        const v = input.fields[i];
        if (!v) {
          if (f.required)
            throw new BadRequestException(f.name + " is required");
          return null;
        }
        return f.type === "date"
          ? parse(z.iso.date(), v)
          : f.type === "number"
            ? parse(z.number(), Number(v))
            : v;
      });
      if (input.recordId) {
        const result = await tx.entry.updateMany({
          where: {
            workspace: id,
            id: input.recordId,
            module: m.name,
            parent: { owner },
          },
          data: { fields },
        });
        if (!result.count) throw new NotFoundException();
        return { id: input.recordId, fields };
      }
      return tx.entry.create({
        data: { workspace: id, id: randomUUID(), module: m.name, fields },
      });
    });
  }
}
@Module({ controllers: [Api] })
class App {}
async function start() {
  const [role] = await db.$queryRaw<
    { name: string }[]
  >`SELECT current_user::text AS name`;
  if (role.name !== "platform_runtime") throw Error("Use platform_runtime");
  const app = await NestFactory.create(App);
  app.use(helmet());
  app.enableCors({ origin: env.WEB_ORIGIN });
  await app.listen(Number(process.env.PORT || 4000));
}
start();
