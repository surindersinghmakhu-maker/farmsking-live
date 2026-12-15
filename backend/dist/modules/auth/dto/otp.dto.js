"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.VerifyMobileOtpDto = exports.SendMobileOtpDto = exports.CompleteOtpRegistrationDto = exports.FirebaseMobileLinkDto = exports.VerifyMobileLinkOtpDto = exports.SendMobileLinkOtpDto = exports.SendEmailOtpDto = exports.SendWhatsAppOtpDto = exports.VerifyLoginOtpDto = exports.SendLoginOtpDto = void 0;
const class_validator_1 = require("class-validator");
const swagger_1 = require("@nestjs/swagger");
class SendLoginOtpDto {
}
exports.SendLoginOtpDto = SendLoginOtpDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: '10-digit mobile number' }),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], SendLoginOtpDto.prototype, "mobile", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Login portal side: CLIENT, PARTNER, or ADMIN', enum: ['CLIENT', 'PARTNER', 'ADMIN'] }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['CLIENT', 'PARTNER', 'ADMIN']),
    __metadata("design:type", String)
], SendLoginOtpDto.prototype, "portal", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Terms of service accepted' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], SendLoginOtpDto.prototype, "termsAccepted", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Referring user King ID, mobile, or referral code' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], SendLoginOtpDto.prototype, "referralCode", void 0);
class VerifyLoginOtpDto {
}
exports.VerifyLoginOtpDto = VerifyLoginOtpDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: '10-digit mobile number' }),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], VerifyLoginOtpDto.prototype, "mobile", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: '6-digit OTP code' }),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], VerifyLoginOtpDto.prototype, "otp", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Login portal side: CLIENT, PARTNER, or ADMIN', enum: ['CLIENT', 'PARTNER', 'ADMIN'] }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['CLIENT', 'PARTNER', 'ADMIN']),
    __metadata("design:type", String)
], VerifyLoginOtpDto.prototype, "portal", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Terms of service accepted' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], VerifyLoginOtpDto.prototype, "termsAccepted", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Referring user King ID, mobile, or referral code' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], VerifyLoginOtpDto.prototype, "referralCode", void 0);
class SendWhatsAppOtpDto {
}
exports.SendWhatsAppOtpDto = SendWhatsAppOtpDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: '10-digit mobile number' }),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^\+?\d{10,15}$/, { message: 'Valid mobile number is required.' }),
    __metadata("design:type", String)
], SendWhatsAppOtpDto.prototype, "mobile", void 0);
class SendEmailOtpDto {
}
exports.SendEmailOtpDto = SendEmailOtpDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Email address' }),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.IsEmail)({}, { message: 'Valid email address is required.' }),
    __metadata("design:type", String)
], SendEmailOtpDto.prototype, "email", void 0);
class SendMobileLinkOtpDto {
}
exports.SendMobileLinkOtpDto = SendMobileLinkOtpDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: '10-digit mobile number' }),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], SendMobileLinkOtpDto.prototype, "mobile", void 0);
class VerifyMobileLinkOtpDto {
}
exports.VerifyMobileLinkOtpDto = VerifyMobileLinkOtpDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: '10-digit mobile number' }),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], VerifyMobileLinkOtpDto.prototype, "mobile", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: '6-digit OTP code' }),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^\d{6}$/, { message: 'OTP must be 6 digits.' }),
    __metadata("design:type", String)
], VerifyMobileLinkOtpDto.prototype, "otp", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Optional account password' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], VerifyMobileLinkOtpDto.prototype, "password", void 0);
class FirebaseMobileLinkDto {
}
exports.FirebaseMobileLinkDto = FirebaseMobileLinkDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Firebase Phone Auth ID token' }),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], FirebaseMobileLinkDto.prototype, "idToken", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Optional account password' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], FirebaseMobileLinkDto.prototype, "password", void 0);
class CompleteOtpRegistrationDto {
}
exports.CompleteOtpRegistrationDto = CompleteOtpRegistrationDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: '10-digit mobile number' }),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CompleteOtpRegistrationDto.prototype, "mobile", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'User full name' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CompleteOtpRegistrationDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Primary selected role: CUSTOMER, FARMER, or GARDENER', enum: ['CUSTOMER', 'FARMER', 'GARDENER'] }),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CompleteOtpRegistrationDto.prototype, "role", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Optional multi-select roles (e.g. FARMER + GARDENER)', isArray: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsIn)(['CUSTOMER', 'FARMER', 'GARDENER'], { each: true }),
    __metadata("design:type", Array)
], CompleteOtpRegistrationDto.prototype, "roles", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Login portal side: CLIENT, PARTNER, or ADMIN', enum: ['CLIENT', 'PARTNER', 'ADMIN'] }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['CLIENT', 'PARTNER', 'ADMIN']),
    __metadata("design:type", String)
], CompleteOtpRegistrationDto.prototype, "portal", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Terms of service accepted' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CompleteOtpRegistrationDto.prototype, "termsAccepted", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: '6-digit postal PIN code' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CompleteOtpRegistrationDto.prototype, "pincode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'State name' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CompleteOtpRegistrationDto.prototype, "state", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'District name' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CompleteOtpRegistrationDto.prototype, "district", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Village or city name' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CompleteOtpRegistrationDto.prototype, "village", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Post Office name' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CompleteOtpRegistrationDto.prototype, "postOffice", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'GPS Latitude' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    __metadata("design:type", Number)
], CompleteOtpRegistrationDto.prototype, "gpsLat", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'GPS Longitude' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    __metadata("design:type", Number)
], CompleteOtpRegistrationDto.prototype, "gpsLng", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'GPS Location Name' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CompleteOtpRegistrationDto.prototype, "gpsLocationName", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'User chosen login password (min 8 characters)' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CompleteOtpRegistrationDto.prototype, "password", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Referring user King ID, mobile, or referral code' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CompleteOtpRegistrationDto.prototype, "referralCode", void 0);
class SendMobileOtpDto {
}
exports.SendMobileOtpDto = SendMobileOtpDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: '10-digit Indian mobile number' }),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^\+?\d{10,15}$/, { message: 'Valid 10-digit mobile number is required.' }),
    __metadata("design:type", String)
], SendMobileOtpDto.prototype, "mobile", void 0);
class VerifyMobileOtpDto {
}
exports.VerifyMobileOtpDto = VerifyMobileOtpDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: '10-digit Indian mobile number' }),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^\+?\d{10,15}$/, { message: 'Valid 10-digit mobile number is required.' }),
    __metadata("design:type", String)
], VerifyMobileOtpDto.prototype, "mobile", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: '4 or 6 digit OTP code' }),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^\d{4,6}$/, { message: 'OTP must be 4 to 6 digits.' }),
    __metadata("design:type", String)
], VerifyMobileOtpDto.prototype, "otp", void 0);
//# sourceMappingURL=otp.dto.js.map