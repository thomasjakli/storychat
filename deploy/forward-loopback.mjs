import { createConnection, createServer } from 'node:net';

// Docker Desktop forwards the published port to the container's network interface.
// Keep the application and OAuth listeners on loopback inside the container.
const forwardPort = Number(process.env.STORYCHAT_FORWARD_PORT);
const loopbackPort = Number(process.env.STORYCHAT_LOOPBACK_PORT);
for (const port of [forwardPort, loopbackPort]) {
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error('Expected an unprivileged TCP port for the local Docker forwarder.');
  }
}
if (forwardPort === loopbackPort) throw new Error('Use distinct forwarding and loopback ports.');

createServer((client) => {
  const upstream = createConnection({ host: '127.0.0.1', port: loopbackPort });
  upstream.on('error', () => client.destroy());
  client.on('error', () => upstream.destroy());
  client.on('close', () => upstream.destroy());
  upstream.on('close', () => client.destroy());
  client.pipe(upstream).pipe(client);
})
  .listen(forwardPort, '0.0.0.0')
  .unref();
