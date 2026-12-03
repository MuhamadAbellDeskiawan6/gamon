import crypto from "crypto";
import { normalizeSiteUrl } from './_lib/site-url.js';

export default async function handler(req, res) {
    if (req.method !== "POST") {
        return res.status(405).json({
            message: "Method Not Allowed"
        });
    }

    const clientId = String(process.env.DOKU_CLIENT_ID || '').trim();
    const secretKey = String(process.env.DOKU_SECRET_KEY || '').trim();
    const baseUrl = String(process.env.DOKU_BASE_URL || '').trim().replace(/\/$/, '');
    const siteUrl = normalizeSiteUrl(process.env.SITE_URL);

    try {
        const { amount, orderId } = req.body;

        if (Number(amount) <= 0) {
            return res.status(200).json({
                success: true,
                freeOrder: true,
                message: "Order gratis, tidak perlu membuka halaman DOKU.",
                response: {
                    payment: {
                        url: null,
                        freeOrder: true
                    }
                }
            });
        }

        if (!clientId || !secretKey || !baseUrl || !siteUrl) {
            return res.status(503).json({ success: false, message: 'Konfigurasi DOKU atau SITE_URL belum lengkap di server.' });
        }

       const timestamp = new Date().toISOString().split('.')[0] + "Z";

     // Di dalam api/create-payment.js
const requestBody = {
    order: {
        amount: amount,
        invoice_number: orderId,
        callback_url: `${siteUrl}/api/doku-notify`
    },
    payment: {
        payment_due_date: 60,
        return_url: `${siteUrl}/photobox.html?orderId=${encodeURIComponent(orderId)}`,

        // paksa QRIS
        payment_method_types: ["QRIS"]
    },
    additional_info: {
        override_notification_url: `${siteUrl}/api/doku-notify`
    }
};

        const jsonBody = JSON.stringify(requestBody);

        console.log("BODY:", jsonBody);

        // Digest
        const digest = crypto
            .createHash("sha256")
            .update(jsonBody)
            .digest("base64");

        // Signature String
        const signatureComponent =
            `Client-Id:${clientId}\n` +
            `Request-Id:${orderId}\n` +
            `Request-Timestamp:${timestamp}\n` +
          `Request-Target:/checkout/v1/payment\n` +
            `Digest:${digest}`;

        // Signature
        const signature = crypto
            .createHmac("sha256", secretKey)
            .update(signatureComponent)
            .digest("base64");

        // console.log("=== DOKU DEBUG ===");
        // console.log("CLIENT ID:", clientId);
        // console.log("REQUEST ID:", orderId);
        // console.log("TIMESTAMP:", timestamp);
        // console.log("DIGEST:", digest);
        // console.log("SIGNATURE:", signature);

        const response = await fetch(
            `${baseUrl}/checkout/v1/payment`,
            {
                method: "POST",
               // Tambahkan Request-Target ke dalam headers fetch:
headers: {
    "Client-Id": clientId,
    "Request-Id": orderId,
    "Request-Timestamp": timestamp,
    "Request-Target": "/checkout/v1/payment", // TAMBAHKAN BARIS INI
    "Digest": digest,
    "Signature": `HMACSHA256=${signature}`,
    "Content-Type": "application/json"
},
                body: jsonBody
            }
        );

        // console.log("BODY:", jsonBody);
console.log("STATUS:", response.status);
// console.log("HEADERS:", Object.fromEntries(response.headers.entries()));
const rawText = await response.text();

// console.log("RESPONSE TEXT:", rawText);

let data;
try {
    data = JSON.parse(rawText);
} catch {
    data = { raw: rawText };
}

console.log(
    "METHODS:",
    data.response?.payment?.payment_method_types
); 

// console.log("STATUS:", response.status);
// console.log("DOKU RESPONSE:", JSON.stringify(data, null, 2));
if (process.env.NODE_ENV !== "production") {
    console.log("STATUS:", response.status);
    console.log("DOKU RESPONSE:", JSON.stringify(data, null, 2));
}
        console.log("=== DOKU RESPONSE ===");
        console.log(JSON.stringify(data, null, 2));

        return res.status(response.status).json(data);

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            error: error.message
        });
    }
}
