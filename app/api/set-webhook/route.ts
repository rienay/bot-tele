import { bot } from '@/lib/telegramBot';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);

    // Endpoint ini hanya aktif jika WEBHOOK_SETUP_KEY diatur, dan harus dipanggil dengan ?key=...
    const setupKey = process.env.WEBHOOK_SETUP_KEY || '';
    if (!setupKey || url.searchParams.get('key') !== setupKey) {
      return new Response(JSON.stringify({ success: false, error: 'Tidak diizinkan.' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 403,
      });
    }

    // Tentukan public URL dari host request atau environment variable
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || url.host;
    const protocol = req.headers.get('x-forwarded-proto') || (url.protocol.replace(':', '') || 'https');
    const webhookUrl = `${protocol}://${host}/api/webhook`;

    const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
    await bot.api.setWebhook(webhookUrl, secret ? { secret_token: secret } : undefined);

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Webhook Telegram berhasil diset!',
        webhookUrl,
      }),
      {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (error: any) {
    return new Response(
      JSON.stringify({
        success: false,
        error: error?.message || 'Gagal mengatur webhook',
      }),
      {
        headers: { 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
}
