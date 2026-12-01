import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';

export default defineConfig({
  base: '/whenFIRE/',
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'fatfire-json-storage',
      configureServer(server) {
        server.middlewares.use('/api/save-json', (req, res) => {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }
          let body = '';
          req.on('data', (chunk) => {
            body += chunk.toString();
          });
          req.on('end', () => {
            try {
              const parsed = JSON.parse(body);
              const rawFilename = parsed.filename || 'retirement-plan.json';
              const safeFilename = path.basename(rawFilename).endsWith('.json')
                ? path.basename(rawFilename)
                : `${path.basename(rawFilename)}.json`;
              const targetPath = path.resolve(process.cwd(), safeFilename);
              fs.writeFileSync(targetPath, JSON.stringify(parsed.data, null, 2), 'utf-8');

              // Also keep expenses.json updated if expenses & profiles are present
              if (parsed.data?.expenses && parsed.data?.profiles) {
                const expensesExport = {
                  profiles: parsed.data.profiles.map((p: { id: string; name: string }) => {
                    const total = parsed.data.expenses
                      .filter((e: { enabled?: boolean; isOneTime?: boolean }) => e.enabled !== false && !e.isOneTime)
                      .reduce((sum: number, e: { values?: Record<string, number> }) => sum + (e.values?.[p.id] ?? 0), 0);
                    return {
                      id: p.id,
                      name: p.name,
                      monthlyTotal: Number(total.toFixed(2)),
                    };
                  }),
                  expenses: parsed.data.expenses.map((e: {
                    id: string;
                    baseCategory: string;
                    fineCategory: string;
                    isOneTime?: boolean;
                    startAge?: number;
                    endAge?: number;
                    values: Record<string, number>;
                  }) => {
                    const row: Record<string, string | number | boolean> = {
                      id: e.id,
                      baseCategory: e.baseCategory,
                      fineCategory: e.fineCategory,
                    };
                    if (e.isOneTime) row.isOneTime = true;
                    if (typeof e.startAge === 'number') row.startAge = e.startAge;
                    if (typeof e.endAge === 'number') row.endAge = e.endAge;
                    for (const p of parsed.data.profiles) {
                      row[p.id] = e.values?.[p.id] ?? 0;
                    }
                    return row;
                  }),
                };
                fs.writeFileSync(
                  path.resolve(process.cwd(), 'expenses.json'),
                  JSON.stringify(expensesExport, null, 2),
                  'utf-8'
                );
              }

              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: true, savedTo: safeFilename }));
            } catch (err) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: String(err) }));
            }
          });
        });
      },
    },
  ],
});
