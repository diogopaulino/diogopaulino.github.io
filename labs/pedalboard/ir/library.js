// Biblioteca local (IndexedDB): arquivos de áudio e projetos de IR deste navegador.

let opening = null;
const open = () => opening ||= new Promise((done, fail) => {
    const r = indexedDB.open('pedalboard', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('arquivos', { keyPath: 'id' }); r.result.createObjectStore('projetos', { keyPath: 'id' }); };
    r.onsuccess = () => done(r.result);
    r.onerror = () => { opening = null; fail(new Error('O navegador não deixou guardar neste aparelho.')); };
});
async function run(store, mode, act) {
    const db = await open();
    return new Promise((done, fail) => { const t = db.transaction(store, mode), r = act(t.objectStore(store)); t.oncomplete = () => done(r.result); t.onerror = t.onabort = () => fail(new Error('Não foi possível guardar. O espaço do navegador pode ter acabado.')); });
}
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const files = new Map();

export async function loadFiles() { for (const f of await run('arquivos', 'readonly', s => s.getAll())) files.set(f.id, f); }
export async function addFile(name, fs, channels) {
    const file = { id: newId(), name, fs, channels: channels.slice(0, 2).map(c => Float32Array.from(c)) };
    files.set(file.id, file);
    await run('arquivos', 'readwrite', s => s.put(file)).catch(() => { });
    return file;
}
export const projects = () => run('projetos', 'readonly', s => s.getAll());
export const saveProject = item => run('projetos', 'readwrite', s => s.put(item));
export const removeProject = id => run('projetos', 'readwrite', s => s.delete(id));
