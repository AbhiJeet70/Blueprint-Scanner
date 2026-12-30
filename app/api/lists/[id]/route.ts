import { fail } from "@/lib/http";
import { owner, readBody } from "@/lib/list-request";
import { changeList, deleteList, listChange } from "@/lib/lists";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const missing = () => fail(404, "This list no longer exists.");

export async function PUT(request: Request, { params }: Context) {
  const person = await owner(request);
  if (person instanceof Response) return person;
  const body = await readBody(request, listChange);
  if (body instanceof Response) return body;
  return (await changeList(person, (await params).id, body.data)) ? Response.json({ ok: true }) : missing();
}

export async function DELETE(request: Request, { params }: Context) {
  const person = await owner(request);
  if (person instanceof Response) return person;
  return (await deleteList(person, (await params).id)) ? Response.json({ ok: true }) : missing();
}
