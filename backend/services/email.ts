import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: parseInt(process.env.SMTP_PORT || "587"),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

interface NotificationItem {
  productName: string;
  category: string;
  expirationDate: string;
  daysLeft: number;
  imageUrl: string;
}

export async function sendExpiryNotification(
  recipients: string[],
  items: NotificationItem[]
): Promise<void> {
  if (recipients.length === 0 || items.length === 0) {
    return;
  }

  const groupedByCategory: Record<string, NotificationItem[]> = {};
  items.forEach((item) => {
    if (!groupedByCategory[item.category]) {
      groupedByCategory[item.category] = [];
    }
    groupedByCategory[item.category].push(item);
  });

  let htmlContent = `
    <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .header { background-color: #ff6b6b; color: white; padding: 20px; text-align: center; }
          .category { margin: 20px 0; }
          .category-title { background-color: #f8f9fa; padding: 10px; font-weight: bold; border-left: 4px solid #ff6b6b; }
          .item { padding: 15px; border-bottom: 1px solid #eee; display: flex; align-items: center; }
          .item img { width: 80px; height: 80px; object-fit: cover; margin-right: 15px; border-radius: 8px; }
          .item-details { flex: 1; }
          .urgent { color: #dc3545; font-weight: bold; }
          .warning { color: #fd7e14; font-weight: bold; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>⚠️ ExpiryWatch Alert</h1>
          <p>Products expiring soon - Action required</p>
        </div>
        <div style="padding: 20px;">
          <p>The following products are expiring soon and need your attention:</p>
  `;

  Object.keys(groupedByCategory).forEach((category) => {
    htmlContent += `
      <div class="category">
        <div class="category-title">${category}</div>
    `;

    groupedByCategory[category].forEach((item) => {
      const urgencyClass = item.daysLeft <= 2 ? "urgent" : "warning";
      htmlContent += `
        <div class="item">
          <img src="${item.imageUrl}" alt="${item.productName}" />
          <div class="item-details">
            <strong>${item.productName}</strong><br/>
            Expires: ${item.expirationDate}<br/>
            <span class="${urgencyClass}">⏰ ${item.daysLeft} day${item.daysLeft !== 1 ? "s" : ""} remaining</span>
          </div>
        </div>
      `;
    });

    htmlContent += `</div>`;
  });

  htmlContent += `
        </div>
      </body>
    </html>
  `;

  await transporter.sendMail({
    from: process.env.FROM_EMAIL || process.env.SMTP_USER,
    to: recipients.join(", "),
    subject: `ExpiryWatch Alert: ${items.length} product${items.length !== 1 ? "s" : ""} expiring soon`,
    html: htmlContent,
  });
}
