// A database and a mailbox on this computer, for trying sign-in without any outside service. Everything is lost when it stops.
import { createServer } from "node:net";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

await new PGLiteSocketServer({ db: new PGlite(), port: 5544, host: "127.0.0.1", maxConnections: 20 }).start();
createServer((socket) => {
  let body = false;
  let letter = "";
  socket.on("error", () => {});
  socket.write("220 local\r\n");
  socket.on("data", (chunk) => {
    const text = chunk.toString();
    if (body) {
      letter += text; // It can arrive in pieces.
      if (letter.endsWith("\r\n.\r\n")) {
        console.log(`Code: ${letter.match(/Your code is (\d{6})/)?.[1]}`);
        body = false;
        letter = "";
        socket.write("250 ok\r\n");
      }
    } else if (text.startsWith("DATA")) {
      body = true;
      socket.write("354 go\r\n");
    } else if (text.startsWith("QUIT")) socket.end("221 bye\r\n");
    else socket.write("250 ok\r\n");
  });
}).listen(2525, "127.0.0.1", () => console.log("Ready"));
