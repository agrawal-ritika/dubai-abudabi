// Shared family notes. Each note is its own file, so two people saving at once never overwrite each other.
import { put, get, list, del } from '@vercel/blob';

const MAX_NOTES = 100;
const ID = /^\d{13}-[a-z0-9]{1,8}$/;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const { blobs } = await list({ prefix: 'notes/', limit: MAX_NOTES });
      const notes = await Promise.all(blobs.map(async (b) => {
        const file = await get(b.pathname, { access: 'private' });
        return file ? JSON.parse(await new Response(file.stream).text()) : null;
      }));
      return res.status(200).json(notes.filter(Boolean).sort((a, b) => b.id.localeCompare(a.id)));
    }
    if (req.method === 'POST') {
      const text = String(req.body?.text ?? '').trim().slice(0, 1000);
      const name = String(req.body?.name ?? '').trim().slice(0, 30);
      if (!text) return res.status(400).json({ error: 'Empty note' });
      const { blobs } = await list({ prefix: 'notes/', limit: MAX_NOTES });
      if (blobs.length >= MAX_NOTES) return res.status(409).json({ error: 'Notes are full. Remove an old one.' });
      const note = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name, text };
      await put(`notes/${note.id}.json`, JSON.stringify(note), { access: 'private', contentType: 'application/json' });
      return res.status(201).json(note);
    }
    if (req.method === 'DELETE') {
      const id = String(req.query?.id ?? '');
      if (!ID.test(id)) return res.status(400).json({ error: 'Bad id' });
      await del(`notes/${id}.json`);
      return res.status(204).end();
    }
    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).end();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Could not reach the notes store' });
  }
}
