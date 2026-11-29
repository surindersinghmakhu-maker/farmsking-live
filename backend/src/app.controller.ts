import { BadRequestException, Body, Controller, Get, Header, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AppService } from './app.service';
import { PrismaService } from './modules/prisma/prisma.service';
import { Role } from '@prisma/client';
import * as argon2 from 'argon2';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { Roles } from './common/decorators/roles.decorator';
import { DYNAMIC_SYSTEM_MODULES, generateDynamicPrivacyPolicyHtml, generateAccountDeletionHtml } from './common/utils/privacy-policy-generator';


@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly prisma: PrismaService,
  ) { }

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  getHealth() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Get('dose')
  @Get('doses')
  @Header('Content-Type', 'text/html')
  getDosePage(): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>FarmsKing - Smart Farming</title>
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon.png?v=7" />
  <link rel="icon" type="image/png" sizes="16x16" href="/favicon.png?v=7" />
  <link rel="shortcut icon" href="/favicon.ico?v=7" />
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=7" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
    body { background-color: #0B0F17; color: #F9FAFB; padding: 16px; min-height: 100vh; }
    .container { max-width: 800px; margin: 0 auto; }
    .header-banner { background: linear-gradient(135deg, #064E3B 0%, #047857 100%); padding: 18px; border-radius: 12px; text-align: center; border: 1.5px solid #10B981; margin-bottom: 16px; box-shadow: 0 4px 12px rgba(16,185,129,0.2); }
    .header-banner h1 { color: #FBBF24; font-size: 22px; font-weight: 900; letter-spacing: 0.5px; }
    .header-banner h2 { color: #A7F3D0; font-size: 14px; font-weight: 800; margin-top: 4px; }
    
    .meta-card { background: #111827; border-radius: 12px; padding: 14px; margin-bottom: 16px; border: 1px solid #374151; }
    .card-title { color: #10B981; font-size: 14px; font-weight: 800; margin-bottom: 12px; }
    .grid-3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; }
    .input-group { display: flex; flex-direction: column; gap: 4px; }
    .input-group label { color: #D1D5DB; font-size: 11px; font-weight: 700; }
    .input-group input { background: #1F2937; border: 1px solid #374151; border-radius: 8px; padding: 9px 12px; color: #FFF; font-size: 13px; font-weight: 600; outline: none; }
    .input-group input:focus { border-color: #10B981; }

    .table-container { background: #111827; border-radius: 12px; border: 1px solid #10B981; overflow: hidden; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; text-align: left; }
    th { background: #065F46; color: #FFF; font-size: 13px; font-weight: 800; padding: 12px; text-transform: uppercase; }
    td { padding: 10px 12px; border-bottom: 1px solid #1F2937; font-size: 13px; color: #F3F4F6; }
    tr:nth-child(even) { background: #111827; }
    tr:nth-child(odd) { background: #1F2937; }
    .sr-col { width: 10%; text-align: center; font-weight: 800; color: #F9FAFB; }
    .prod-col { width: 60%; font-weight: 600; }
    .qty-col { width: 30%; text-align: center; }
    .qty-input { background: #0F172A; border: 1px solid #374151; border-radius: 6px; padding: 6px 10px; color: #34D399; font-size: 13px; font-weight: 700; text-align: center; width: 100%; outline: none; }
    .qty-input:focus { border-color: #10B981; }

    .pdf-btn { background: #059669; color: white; width: 100%; padding: 14px; border-radius: 10px; border: none; font-size: 16px; font-weight: 800; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 4px 12px rgba(16,185,129,0.3); transition: background 0.2s; }
    .pdf-btn:hover { background: #047857; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header-banner">
      <h1>🌼 MARIGOLD PRODUCTION 🌼</h1>
      <h2>(DRENCHING SCHEDULE)</h2>
    </div>

    <div class="meta-card">
      <div class="card-title">📌 Farmer & Field Information</div>
      <div class="grid-3">
        <div class="input-group">
          <label>👤 Farmer / Customer Name</label>
          <input type="text" id="farmerName" placeholder="Enter Farmer Name">
        </div>
        <div class="input-group">
          <label>📏 Area (Acres/Bigha)</label>
          <input type="text" id="area" value="1 Acre">
        </div>
        <div class="input-group">
          <label>🌱 Total Plants Heading</label>
          <input type="text" id="plantsCount" value="10,000 Plants">
        </div>
      </div>
    </div>

    <div class="table-container">
      <table>
        <thead>
          <tr>
            <th style="text-align: center;">Sr. No.</th>
            <th>Product</th>
            <th style="text-align: center;">Quantity</th>
          </tr>
        </thead>
        <tbody id="tableBody"></tbody>
      </table>
    </div>

    <button class="pdf-btn" onclick="generatePDF()">📄 MAKE PDF REPORT</button>
  </div>

  <script>
    const scheduleItems = [
      { srNo: 1, product: 'Jaggery (Gud)', quantity: '3 kg' },
      { srNo: 2, product: 'Fulvic Acid', quantity: '500 g' },
      { srNo: 3, product: 'DAP', quantity: '10 kg' },
      { srNo: 4, product: 'MOP', quantity: '15 kg' },
      { srNo: 5, product: 'Urea* (Apply only where growth is less)', quantity: '5 kg' },
      { srNo: 6, product: 'Mustard Cake', quantity: '10 kg' },
      { srNo: 7, product: 'Neem Cake', quantity: '5 kg' },
      { srNo: 8, product: 'Sulphur', quantity: '2 kg' },
      { srNo: 9, product: 'Magnesium Sulphate', quantity: '2 kg' },
      { srNo: 10, product: 'Roko Fungicide', quantity: '250 g' },
      { srNo: 11, product: 'Humic Acid', quantity: '2 kg' },
      { srNo: 12, product: 'Boron 20%', quantity: '500 g' },
      { srNo: 13, product: 'Biovita', quantity: '500 g' },
      { srNo: 14, product: 'Amino Acid (Liquid 20%/50%)', quantity: '500 ml' },
      { srNo: 15, product: 'Chelated Iron (Fe 12%)', quantity: '250 g' },
      { srNo: 16, product: 'Chelated Zinc (Zn EDTA 12%)', quantity: '500 g' },
      { srNo: 17, product: 'Chelated Calcium (10–12%)', quantity: '500 g' },
      { srNo: 18, product: 'Sai power plus/multiplex kranti', quantity: '500 ml' }
    ];

    function renderTable() {
      const tbody = document.getElementById('tableBody');
      tbody.innerHTML = scheduleItems.map((item, idx) => \`
        <tr>
          <td class="sr-col">\${item.srNo}</td>
          <td class="prod-col">\${item.product}</td>
          <td class="qty-col">
            <input type="text" class="qty-input" value="\${item.quantity}" onchange="scheduleItems[\${idx}].quantity = this.value">
          </td>
        </tr>
      \`).join('');
    }

    function escapeHtml(raw) {
      return String(raw ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function generatePDF() {
      const farmerName = escapeHtml(document.getElementById('farmerName').value || 'FarmsKing Partner Farmer');
      const area = escapeHtml(document.getElementById('area').value || '1 Acre');
      const plantsCount = escapeHtml(document.getElementById('plantsCount').value || '10,000 Plants');

      const printWindow = window.open('', '_blank');
      const rowsHtml = scheduleItems.map(item => \`
        <tr>
          <td style="border: 1px solid #10b981; padding: 10px; text-align: center; font-weight: bold; width: 12%;">\${escapeHtml(item.srNo)}</td>
          <td style="border: 1px solid #10b981; padding: 10px; font-weight: 600; width: 58%;">\${escapeHtml(item.product)}</td>
          <td style="border: 1px solid #10b981; padding: 10px; text-align: center; color: #15803d; font-weight: bold; width: 30%;">\${escapeHtml(item.quantity)}</td>
        </tr>
      \`).join('');

      const printHtml = \`
        <!DOCTYPE html>
        <html>
        <head>
          <title>MARIGOLD PRODUCTION DRENCHING SCHEDULE - FarmsKing</title>
          <style>
            @page { size: A4; margin: 12mm 15mm; }
            body { font-family: Arial, sans-serif; padding: 16px; color: #111827; }
            .header-banner { background: #14532d; color: white; padding: 18px; border-radius: 10px; text-align: center; margin-bottom: 20px; page-break-inside: avoid; }
            .header-banner h1 { margin: 0; color: #facc15; font-size: 24px; }
            .header-banner h2 { margin: 4px 0 0 0; color: #fef08a; font-size: 16px; }
            .farmer-meta { display: flex; justify-content: space-between; background: #f0fdf4; border: 2px solid #16a34a; padding: 12px 18px; border-radius: 8px; margin-bottom: 20px; font-size: 14px; font-weight: bold; page-break-inside: avoid; }
            table { width: 100%; border-collapse: collapse; }
            tr { page-break-inside: avoid; }
            th { background-color: #15803d; color: white; padding: 10px; border: 1px solid #15803d; text-transform: uppercase; font-size: 13px; }
            td { font-size: 13px; }
            .footer { margin-top: 30px; text-align: center; font-size: 12px; color: #6b7280; border-top: 1px solid #e5e7eb; padding-top: 10px; page-break-inside: avoid; }
          </style>
        </head>
        <body>
          <div class="header-banner">
            <h1>🌼 MARIGOLD PRODUCTION 🌼</h1>
            <h2>(DRENCHING SCHEDULE)</h2>
          </div>
          <div class="farmer-meta">
            <div>👤 Farmer Name: \${farmerName}</div>
            <div>📏 Area: \${area}</div>
            <div>🌱 Total Plants: \${plantsCount}</div>
          </div>
          <table>
            <thead>
              <tr>
                <th style="width: 12%;">Sr. No.</th>
                <th style="width: 58%;">Product</th>
                <th style="width: 30%;">Quantity</th>
              </tr>
            </thead>
            <tbody>\${rowsHtml}</tbody>
          </table>
          <div class="footer">
            <p>Generated via FarmsKing National Portal • www.farmsking.in</p>
          </div>
          <script>window.onload = function() { window.print(); }</script>
        </body>
        </html>
      \`;

      printWindow.document.write(printHtml);
      printWindow.document.close();
    }

    renderTable();
  </script>
</body>
</html>`;
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @Post('sync-users')
  async syncUsers(@Body() body: { users: any[] }) {
    if (!Array.isArray(body.users)) {
      throw new BadRequestException('users must be an array');
    }
    const results: any[] = [];
    for (const u of body.users) {
      if (!u.mobile || !u.passwordHash) continue;
      const cleanMobile = u.mobile.trim();
      const existing = await this.prisma.user.findFirst({ where: { mobile: cleanMobile } });

      const userData = {
        kingId: u.kingId ?? '00000000',
        mobile: cleanMobile,
        passwordHash: u.passwordHash,
        role: u.role ?? Role.CUSTOMER,
        roles: Array.isArray(u.roles) && u.roles.length > 0 ? u.roles : [u.role ?? Role.CUSTOMER],
        deactivatedRoles: Array.isArray(u.deactivatedRoles) ? u.deactivatedRoles : [],
        name: u.name ?? 'User',
        email: u.email ?? null,
        village: u.village ?? null,
        district: u.district ?? null,
        state: u.state ?? null,
        pincode: u.pincode ?? null,
        postOffice: u.postOffice ?? null,
        sprayTankSizeL: u.sprayTankSizeL ?? null,
        soilType: u.soilType ?? null,
        waterType: u.waterType ?? null,
        preferredLanguage: u.preferredLanguage ?? 'en',
        advisorType: u.advisorType ?? null,
        operatorPermissions: Array.isArray(u.operatorPermissions) ? u.operatorPermissions : [],
        upiId: u.upiId ?? null,
        deletedAt: u.deletedAt ? new Date(u.deletedAt) : null,
      };

      if (existing) {
        const updated = await this.prisma.user.update({
          where: { id: existing.id },
          data: userData,
        });
        results.push({ mobile: cleanMobile, action: 'updated', id: updated.id });
      } else {
        const created = await this.prisma.user.create({
          data: userData,
        });
        results.push({ mobile: cleanMobile, action: 'created', id: created.id });
      }
    }
    return { success: true, count: results.length, details: results };
  }


  @Get('privacy-policy')
  @Get('privacy-policy.html')
  @Get('privacy')
  @Header('Content-Type', 'text/html')
  getPrivacyPolicyPage(): string {
    return generateDynamicPrivacyPolicyHtml('https://farmsking.in');
  }

  @Get('account-deletion')
  @Get('account-deletion.html')
  @Header('Content-Type', 'text/html')
  getAccountDeletionPage(): string {
    return generateAccountDeletionHtml('https://farmsking.in');
  }

  @Get('api/privacy-policy')
  getPrivacyPolicyJson() {
    return {
      success: true,
      appName: 'FarmsKing',
      version: '1.0.0',
      lastUpdated: new Date().toISOString(),
      modules: DYNAMIC_SYSTEM_MODULES,
      deletionUrl: 'https://farmsking.in/account-deletion',
      supportEmail: 'farmskingindia@gmail.com',
      helpline: '+91 95776-22000',
    };
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('api/request-account-deletion')
  @Post('request-account-deletion')
  async requestAccountDeletion(@Body() body: { mobile?: string; password?: string; reason?: string }) {
    if (!body.mobile || body.mobile.trim().length !== 10) {
      throw new BadRequestException('Please provide a valid 10-digit mobile number.');
    }
    const cleanMobile = body.mobile.trim();
    const user = await this.prisma.user.findFirst({
      where: { mobile: cleanMobile, deletedAt: null },
    });

    if (!user) {
      throw new BadRequestException('No active FarmsKing account found for this mobile number.');
    }

    if (!body.password || !body.password.trim()) {
      throw new BadRequestException(
        'Account password is required to verify deletion here. OTP-only Farmer, Worker, and Customer accounts can confirm deletion after logging in under More -> Delete Account.',
      );
    }

    if (!user.passwordHash) {
      throw new BadRequestException(
        'This account uses Mobile OTP login. Please sign in via OTP inside the FarmsKing app under More -> Delete Account.',
      );
    }

    const isValid = await argon2.verify(user.passwordHash, body.password);
    if (!isValid) {
      throw new BadRequestException('Invalid password. Could not verify account deletion request.');
    }

    // 1. Rename mobile & email to unique deleted markers so the mobile number is freed up
    // and historical records (orders, bills, ledger entries) remain relational without breaking.
    const prefix = `${cleanMobile}_del_`;
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let delMobile = `${prefix}${Date.now()}`;
    for (let i = 0; i < alphabet.length; i += 1) {
      const candidate = `${prefix}${alphabet[i]}`;
      const conflict = await this.prisma.user.findFirst({
        where: { mobile: candidate, id: { not: user.id } },
        select: { id: true },
      });
      if (!conflict) {
        delMobile = candidate;
        break;
      }
    }

    let delEmail: string | null = null;
    if (user.email) {
      const cleanEmail = user.email.trim();
      const emailPrefix = `${cleanEmail}_del_`;
      delEmail = `${emailPrefix}${Date.now()}`;
      for (let i = 0; i < alphabet.length; i += 1) {
        const candidate = `${emailPrefix}${alphabet[i]}`;
        const conflict = await this.prisma.user.findFirst({
          where: { email: candidate, id: { not: user.id } },
          select: { id: true },
        });
        if (!conflict) {
          delEmail = candidate;
          break;
        }
      }
    }

    // 2. Anonymize user PII & mark deleted while preserving King ID for audit ledger integrity
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        deletedAt: new Date(),
        name: 'Deleted Account',
        mobile: delMobile,
        email: delEmail,
        googleId: null,
        photoUrl: null,
        village: null,
        district: null,
        state: null,
        pincode: null,
        postOffice: null,
        upiId: null,
        panNumber: null,
        panDocUrl: null,
        aadhaarLast4: null,
        aadhaarDocUrl: null,
        gstin: null,
        mandiLicenseNo: null,
        bankAccountNumber: null,
        bankIfsc: null,
        bankAccountHolderName: null,
        billPrintingAddress: null,
        farmName: null,
        farmAddress: null,
        farmMobile: null,
        specialization: null,
        bio: null,
        yearsExperience: null,
        gpsLat: null,
        gpsLng: null,
        gpsLocationName: null,
        securityQuestion: null,
        securityAnswerHash: null,
        passwordHash: 'ACCOUNT_DELETED_PERMANENTLY',
      },
    });

    return {
      success: true,
      message: 'Your FarmsKing ID and account have been permanently deleted. Your mobile number has been unlinked and freed, while linked historical records (orders, bills, audit ledger) remain safely preserved.',
      deletedAt: new Date().toISOString(),
    };
  }
}

