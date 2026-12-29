import net from 'node:net';

/** Kleiner SMTP-Server nur für Tests: nimmt Mails an und verschickt nichts. */
export type CaughtMail = { from: string; to: string[]; raw: string; headers: Record<string, string>; text: string; html: string };

function decodeWords(s: string): string {
  return s
    .replace(/(=\?[^?]+\?[QB]\?[^?]*\?=)\s+(?==\?)/gi, '$1')
    .replace(/=\?([^?]+)\?([QB])\?([^?]*)\?=/gi, (_, _cs: string, enc: string, data: string) =>
      enc.toUpperCase() === 'B' ? Buffer.from(data, 'base64').toString('utf8') : decodeQp(data.replace(/_/g, ' ')),
    );
}

function decodeQp(s: string): string {
  const bytes: number[] = [];
  const joined = s.replace(/=\r?\n/g, '');
  for (let i = 0; i < joined.length; i++) {
    if (joined[i] === '=' && /^[0-9A-F]{2}$/i.test(joined.slice(i + 1, i + 3))) {
      bytes.push(parseInt(joined.slice(i + 1, i + 3), 16));
      i += 2;
    } else bytes.push(...Buffer.from(joined[i], 'utf8'));
  }
  return Buffer.from(bytes).toString('utf8');
}

function part(raw: string, type: string): string {
  const m = new RegExp(`Content-Type: ${type}[^]*?\\r\\n\\r\\n([^]*?)\\r\\n--`, 'i').exec(raw);
  if (!m) return '';
  const head = m[0].slice(0, m[0].indexOf('\r\n\r\n'));
  if (/base64/i.test(head)) return Buffer.from(m[1], 'base64').toString('utf8').replace(/\r\n/g, '\n');
  return (/quoted-printable/i.test(head) ? decodeQp(m[1]) : m[1]).replace(/\r\n/g, '\n');
}

function parse(from: string, to: string[], raw: string): CaughtMail {
  const headers: Record<string, string> = {};
  for (const line of raw.slice(0, raw.indexOf('\r\n\r\n')).replace(/\r\n[ \t]+/g, ' ').split('\r\n')) {
    const i = line.indexOf(':');
    headers[line.slice(0, i).toLowerCase()] = decodeWords(line.slice(i + 1).trim());
  }
  return { from, to, raw, headers, text: part(raw, 'text/plain'), html: part(raw, 'text/html') };
}

export async function startFakeSmtp(port = 0) {
  const mails: CaughtMail[] = [];
  const state = { reject: false };
  const server = net.createServer((sock) => {
    let from = '';
    let to: string[] = [];
    let buf = '';
    let data: string | null = null;
    const say = (s: string) => sock.write(`${s}\r\n`);
    say('220 fake');
    sock.on('error', () => {});
    sock.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      for (;;) {
        if (data != null) {
          const end = buf.indexOf('\r\n.\r\n');
          if (end < 0) return;
          mails.push(parse(from, to, buf.slice(0, end).replace(/\r\n\.\./g, '\r\n.') + '\r\n'));
          buf = buf.slice(end + 5);
          data = null;
          to = [];
          say('250 OK');
          continue;
        }
        const nl = buf.indexOf('\r\n');
        if (nl < 0) return;
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 2);
        const cmd = line.slice(0, 4).toUpperCase();
        if (cmd === 'MAIL') from = /<([^>]*)>/.exec(line)?.[1] ?? '';
        if (cmd === 'RCPT') {
          if (state.reject) {
            say('550 abgelehnt');
            continue;
          }
          to.push(/<([^>]*)>/.exec(line)?.[1] ?? '');
        }
        if (cmd === 'DATA') {
          data = '';
          say('354 los');
        } else if (cmd === 'QUIT') {
          say('221 bye');
          sock.end();
        } else say('250 OK');
      }
    });
  });
  await new Promise<void>((r) => server.listen(port, '127.0.0.1', r));
  return { port: (server.address() as net.AddressInfo).port, mails, state, close: () => new Promise<void>((r) => server.close(() => r())) };
}
