// =======================================================
// 1. إعدادات Telegram API - سيتم جلبها من البيئة
// =======================================================
// Deno Deploy سيقرأ هذه المتغيرات من الإعدادات
const BOT_TOKEN = Deno.env.get("BOT_TOKEN") || "FAKE_TOKEN";
const CHAT_ID = Deno.env.get("CHAT_ID") || "-1001234567890";
// =======================================================

// مسار الـ API لإرسال المستندات
const TELEGRAM_UPLOAD_URL = `https://api.telegram.org/bot${BOT_TOKEN}/sendDocument`;

// نقطة دخول السيرفر
Deno.serve(async (req) => {
    // 1. تفعيل CORS لتمكين الاتصال من أي موقع (مجاني)
    const corsHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
    };

    // معالجة طلبات OPTIONS (مهم جداً للـ CORS)
    if (req.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (req.method !== 'POST') {
        return new Response(
            JSON.stringify({ success: false, message: 'Only POST method is allowed.' }),
            { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    }

    if (!BOT_TOKEN || BOT_TOKEN === "FAKE_TOKEN") {
        return new Response(
            JSON.stringify({ success: false, message: "Server Error: BOT_TOKEN is not configured." }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    }

    try {
        // 2. قراءة الملف من الـ POST Body
        // Deno يتعامل مع الـ FormData لقراءة الملفات المرفوعة
        const formData = await req.formData();
        const file = formData.get('file');

        if (!file || typeof file === 'string') {
            return new Response(
                JSON.stringify({ success: false, message: "No file part in the request (Field name must be 'file')." }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        // 3. بناء طلب الـ FormData جديد لـ Telegram
        const telegramFormData = new FormData();
        telegramFormData.append('chat_id', CHAT_ID);
        telegramFormData.append('caption', `Uploaded via Web App: ${file.name}`);
        // إضافة الملف تحت اسم 'document' (مطلوب من Telegram)
        telegramFormData.append('document', file, file.name); 

        // 4. إرسال الملف إلى Telegram
        const telegramResponse = await fetch(TELEGRAM_UPLOAD_URL, {
            method: 'POST',
            body: telegramFormData,
        });

        if (!telegramResponse.ok) {
            const errorText = await telegramResponse.text();
            throw new Error(`Telegram API Upload Failed: ${telegramResponse.status} - ${errorText}`);
        }

        const data = await telegramResponse.json();

        if (data.ok) {
            const documentInfo = data.result.document || data.result.photo.pop();
            const fileId = documentInfo.file_id;
            
            // 5. الحصول على رابط التحميل المباشر
            const getFileUrl = `https://api.telegram.org/bot${BOT_TOKEN}/getFile?file_id=${fileId}`;
            const fileResponse = await fetch(getFileUrl);
            const fileData = await fileResponse.json();

            if (fileData.ok) {
                const filePath = fileData.result.file_path;
                // الرابط النهائي لتحميل الملف (مؤقت)
                const downloadUrl = `https://api.telegram.org/file/bot${BOT_TOKEN}/${filePath}`;

                return new Response(
                    JSON.stringify({
                        success: true,
                        url: downloadUrl,
                        message: "File uploaded and temporary URL generated."
                    }),
                    { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                );
            } else {
                throw new Error("Failed to get file path from Telegram.");
            }
        } else {
            throw new Error(`Telegram API Error: ${data.description || 'Unknown error'}`);
        }

    } catch (e) {
        console.error(e);
        return new Response(
            JSON.stringify({ success: false, message: e.message || "An unexpected server error occurred." }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    }
});
