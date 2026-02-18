import { neon } from '@neondatabase/serverless';

export const config = { runtime: 'edge' };

export default async function handler(req) {
    // CORS
    if (req.method === 'OPTIONS') {
        return new Response(null, {
            status: 200,
            headers: {
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Methods': 'GET, OPTIONS',
                'Access-Control-Allow-Headers': 'Content-Type',
            },
        });
    }

    try {
        const sql = neon(process.env.DATABASE_URL);

        const tallyRows = await sql`
            SELECT route_id, COUNT(*)::int as count
            FROM votes
            GROUP BY route_id
        `;

        const voterRows = await sql`
            SELECT name, route_id FROM votes ORDER BY voted_at DESC
        `;

        const tally = {};
        const voters = {};
        for (const row of tallyRows) {
            tally[row.route_id] = row.count;
        }
        for (const row of voterRows) {
            if (!voters[row.route_id]) voters[row.route_id] = [];
            voters[row.route_id].push(row.name);
        }

        return new Response(JSON.stringify({ success: true, tally, voters }), {
            status: 200,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
        });
    } catch (err) {
        console.error('Results error:', err);
        return new Response(JSON.stringify({ error: 'Internal server error' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
        });
    }
}
