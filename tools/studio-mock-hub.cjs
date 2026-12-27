// 測試用的假 GitHub，有記憶：存進去的讀得回來（不會存到真的 GitHub）。S.file／S.json 讀現在的檔案、S.log 每次存檔的說明、S.fail＝假裝壞掉
const fs = require('fs'), R = require('path').resolve(__dirname, '..') + '/';
module.exports = function hub() {
  const S = { blobs: {}, trees: {}, commits: { c0: { files: {} } }, head: 'c0', n: 0, log: [], delay: 120, fail: 0 };
  const disk = (f) => (fs.existsSync(R + f) && fs.statSync(R + f).isFile() ? fs.readFileSync(R + f, 'utf8') : null);
  S.file = (f, ref = S.head) => { const m = (S.commits[ref] || S.commits.c0).files; return f in m ? m[f] : disk(f); };
  S.json = (f) => JSON.parse(S.file(f) || 'null');
  S.route = async (r) => {
    const q = r.request().method(), u = new URL(r.request().url()), p = decodeURIComponent(u.pathname.replace('/repos/annieshyu/ame-museum', ''));
    const J = (b, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) }).catch(() => {});
    await new Promise((k) => setTimeout(k, S.delay));
    if (S.fail) return J({}, S.fail);
    const b = q === 'GET' ? {} : JSON.parse(r.request().postData() || '{}');
    let m;
    if ((m = p.match(/^\/contents\/(.+)/))) { const t = S.file(m[1], u.searchParams.get('ref')); return t == null ? J({}, 404) : r.fulfill({ status: 200, body: t }).catch(() => {}); }
    if (p.startsWith('/git/ref/')) return J({ object: { sha: S.head } });
    if (p === '/git/blobs') { const s = 'b' + ++S.n; S.blobs[s] = b.encoding === 'base64' ? Buffer.from(b.content, 'base64') : b.content; return J({ sha: s }); }
    if ((m = p.match(/^\/git\/blobs\/(.+)/))) return r.fulfill({ status: 200, body: S.blobs[m[1]] }).catch(() => {});
    if (p === '/git/trees') { const f = { ...S.commits[b.base_tree.slice(1)].files }; for (const x of b.tree) f[x.path] = x.sha ? S.blobs[x.sha] ?? '(檔案)' : null; const s = 't' + ++S.n; S.trees[s] = f; return J({ sha: s }); }
    if ((m = p.match(/^\/git\/trees\/([^:]+):(.+)/))) { const d = R + m[2]; return fs.existsSync(d) ? J({ tree: fs.readdirSync(d).map((x) => ({ path: x, type: 'blob', sha: 'x-' + x })) }) : J({}, 404); }
    if (p === '/git/commits') { const s = 'c' + ++S.n; S.commits[s] = { files: S.trees[b.tree], parent: b.parents[0], message: b.message }; return J({ sha: s }); }
    if ((m = p.match(/^\/git\/commits\/(.+)/))) return J({ sha: m[1], tree: { sha: 'T' + m[1] } });
    if (p.startsWith('/git/refs/')) { if (S.commits[b.sha].parent !== S.head) return J({}, 422); S.head = b.sha; S.log.push(S.commits[b.sha].message); return J({}); }
    return J({ permissions: { push: true } });
  };
  return S;
};
