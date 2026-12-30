import { fail } from "@/lib/http";
import { owner, readBody } from "@/lib/list-request";
import { addList, deleteAllLists, MAX_LISTS, newList } from "@/lib/lists";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const person = await owner(request);
  if (person instanceof Response) return person;
  const body = await readBody(request, newList);
  if (body instanceof Response) return body;
  const id = await addList(person, body.name, body.data);
  return id ? Response.json({ id }) : fail(409, `You have ${MAX_LISTS} saved lists. Delete one to save another.`);
}

export async function DELETE(request: Request) {
  const person = await owner(request);
  if (person instanceof Response) return person;
  await deleteAllLists(person);
  return Response.json({ ok: true });
}
