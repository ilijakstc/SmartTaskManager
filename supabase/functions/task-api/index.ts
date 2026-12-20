import { createClient } from 'npm:@supabase/supabase-js@2.90.1';
import { localDate, selectTasks, taskFilters, taskView, type TaskRow } from './tasks.ts';
import { HttpError, patchFields, readObject, taskFields } from './input.ts';

const allowedOrigin = Deno.env.get('APP_ORIGIN') ?? 'http://127.0.0.1:4200';

Deno.serve(async request => {
  const origin = request.headers.get('Origin');
  const headers = {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-time-zone',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
  };
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers });

  try {
    if (origin && origin !== allowedOrigin) throw new HttpError(403, 'FORBIDDEN', 'Origin is not allowed.');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });

    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const today = localDate(request.headers.get('X-Time-Zone'));
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/(?:functions\/v1\/)?task-api(?=\/|$)/, '');
    if (request.method === 'GET' && path === '/tasks') {
      const filters = taskFilters(url.searchParams);
      const tasks: TaskRow[] = [];
      const pageSize = 500;
      let cursor: string | undefined;
      for (;;) {
        let query = client.from('tasks').select('*').order('id').limit(pageSize);
        if (filters.status === 'DONE') query = query.not('completed_at', 'is', null);
        if (filters.status === 'OPEN') query = query.is('completed_at', null);
        if (cursor) query = query.gt('id', cursor);
        const { data, error } = await query;
        if (error) throw error;
        tasks.push(...data);
        if (data.length < pageSize) break;
        cursor = data.at(-1)!.id;
      }
      return json({ items: selectTasks(tasks, today, filters) });
    }
    const taskMatch = path.match(/^\/tasks\/([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i);
    if (request.method === 'GET' && taskMatch) {
      const { data, error } = await client.from('tasks').select().eq('id', taskMatch[1]).maybeSingle();
      if (error) throw error;
      if (!data) throw new HttpError(404, 'NOT_FOUND', 'Task not found.');
      return json(taskView(data, today));
    }
    const completionMatch = path.match(/^\/tasks\/([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})\/(complete|reopen)$/i);
    if (request.method === 'POST' && completionMatch) {
      const [, id, action] = completionMatch;
      const isComplete = action.toLowerCase() === 'complete';
      // Predicate keeps retried completions from replacing the original timestamp.
      const update = client.from('tasks').update({ completed_at: isComplete ? new Date().toISOString() : null })
        .eq('id', id);
      const conditional = isComplete ? update.is('completed_at', null) : update.not('completed_at', 'is', null);
      const { data, error } = await conditional.select().maybeSingle();
      if (error) throw error;
      if (data) return json(taskView(data, today));

      const existing = await client.from('tasks').select().eq('id', id).maybeSingle();
      if (existing.error) throw existing.error;
      if (!existing.data) throw new HttpError(404, 'NOT_FOUND', 'Task not found.');
      return json(taskView(existing.data, today));
    }
    if (request.method === 'PATCH' && taskMatch) {
      const body = await readObject(request);
      const id = taskMatch[1];
      const changes = patchFields(body);
      const { data, error } = await client.from('tasks').update(changes).eq('id', id).select().maybeSingle();
      if (error) throw error;
      if (!data) throw new HttpError(404, 'NOT_FOUND', 'Task not found.');
      return json(taskView(data, today));
    }
    if (request.method === 'DELETE' && taskMatch) {
      const { data, error } = await client.from('tasks').delete().eq('id', taskMatch[1]).select('id').maybeSingle();
      if (error) throw error;
      if (!data) throw new HttpError(404, 'NOT_FOUND', 'Task not found.');
      return new Response(null, { status: 204, headers });
    }
    if (request.method === 'POST' && path === '/tasks') {
      const fields = taskFields(await readObject(request));
      const { data, error } = await client.from('tasks').insert(fields).select().single();
      if (error) throw error;
      return json(taskView(data, today), 201);
    }
    throw new HttpError(404, 'NOT_FOUND', 'This operation was not found.');
  } catch (error) {
    if (error instanceof HttpError) {
      return json({ error: { code: error.code, message: error.message, field: error.field } }, error.status);
    }
    console.error('Task API error', error instanceof Error ? error.name : 'database request');
    return json({ error: { code: 'SERVER_ERROR', message: 'Could not save or load tasks. Try again.' } }, 500);
  }
});
