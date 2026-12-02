import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const limit = 3 * 1024 * 1024;
const headers = { "Cache-Control": "private, no-store" };
type Context = { params: { slug: string } };

function failure(status: number) {
  return NextResponse.json({ error: true }, { status, headers });
}

async function findAlbum(slug: string) {
  const db = getAdminSupabase();
  if (!db || !/^[a-z0-9-]{3,80}$/.test(slug)) return null;
  const { data: event } = await db.from("events").select("id,host_id,album_open,starts_at")
    .eq("slug", slug).maybeSingle();
  if (!event) return null;
  return { db, event, bucket: db.storage.from("event-photos") };
}

function imageType(bytes: Buffer) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mime: "image/jpeg", suffix: "jpg" };
  if (bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return { mime: "image/png", suffix: "png" };
  if (bytes.toString("ascii",0,4) === "RIFF" && bytes.toString("ascii",8,12) === "WEBP") return { mime: "image/webp", suffix: "webp" };
  return null;
}

export async function GET(_request: Request, { params }: Context) {
  const album = await findAlbum(params.slug);
  if (!album?.event.album_open || Date.parse(album.event.starts_at) > Date.now()) return failure(404);
  const { data, error } = await album.db.from("event_photos").select("id,object_path")
    .eq("event_id", album.event.id).order("created_at").order("id").limit(30);
  if (error || !data) return failure(502);
  if (!data.length) return NextResponse.json({ photos: [] }, { headers });
  const { data: links, error: signingError } = await album.bucket.createSignedUrls(data.map(photo => photo.object_path), 600);
  if (signingError || !links) return failure(502);
  const urls = new Map(links.map(link => [link.path, link.signedUrl]));
  const photos = data.flatMap(({ id, object_path }) => {
    const url = urls.get(object_path);
    return url ? [{ id, url }] : [];
  });
  return NextResponse.json({ photos }, { headers });
}

export async function POST(request: Request, { params }: Context) {
  const contentLength = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(contentLength) || contentLength <= 0 || contentLength > limit + 16_384) return failure(413);
  const album = await findAlbum(params.slug);
  if (!album?.event.album_open || Date.parse(album.event.starts_at) > Date.now()) return failure(404);

  let form: FormData;
  try { form = await request.formData(); } catch { return failure(400); }
  const file = form.get("photo");
  const guestKey = form.get("guestKey");
  if (!file || typeof file === "string" || file.size > limit || file.size < 12 ||
      typeof guestKey !== "string" || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(guestKey)) return failure(400);
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = imageType(bytes);
  if (!type || type.mime !== file.type) return failure(415);

  const { data: reply, error: authError } = await album.db.from("rsvps").select("id")
    .eq("event_id", album.event.id).eq("guest_key", guestKey).maybeSingle();
  if (authError) return failure(502);
  if (!reply) return failure(403);

  const id = randomUUID();
  const path = `${album.event.id}/${id}.${type.suffix}`;
  const upload = await album.bucket.upload(path, bytes, { contentType: type.mime });
  if (upload.error) return failure(502);
  const created = await album.db.rpc("register_event_photo", {
    p_event_id: album.event.id, p_photo_id: id, p_guest_key: guestKey, p_path: path,
  });
  if (created.error || created.data !== true) {
    await album.bucket.remove([path]);
    return failure(created.error ? 502 : 409);
  }
  return NextResponse.json({ id }, { status: 201, headers });
}

export async function DELETE(request: Request, { params }: Context) {
  const user = await getCurrentUser();
  const album = user ? await findAlbum(params.slug) : null;
  if (!album || album.event.host_id !== user?.id) return failure(404);
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return failure(400);
  const { data, error } = await album.db.from("event_photos").select("object_path")
    .eq("id", id).eq("event_id", album.event.id).maybeSingle();
  if (error) return failure(502);
  if (data) {
    const removed = await album.bucket.remove([data.object_path]);
    if (removed.error) return failure(502);
    const deleted = await album.db.from("event_photos").delete().eq("id", id).eq("event_id", album.event.id);
    if (deleted.error) return failure(502);
  }
  return new Response(null, { status: 204, headers });
}
