import { createClient } from 'npm:@supabase/supabase-js@2.90.1';
import { localDate, taskView } from './tasks.ts';
import { HttpError, readObject, taskFields } from './input.ts';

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
      const { data, error } = await client.from('tasks').select('*').order('created_at');
      if (error) throw error;
      return json({ items: data.map(row => taskView(row, today)) });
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
