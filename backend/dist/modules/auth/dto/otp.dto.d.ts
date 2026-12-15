export declare class SendLoginOtpDto {
    mobile: string;
    portal?: 'CLIENT' | 'PARTNER' | 'ADMIN';
    termsAccepted?: boolean;
    referralCode?: string;
}
export declare class VerifyLoginOtpDto {
    mobile: string;
    otp: string;
    portal?: 'CLIENT' | 'PARTNER' | 'ADMIN';
    termsAccepted?: boolean;
    referralCode?: string;
}
export declare class SendWhatsAppOtpDto {
    mobile: string;
}
export declare class SendEmailOtpDto {
    email: string;
}
export declare class SendMobileLinkOtpDto {
    mobile: string;
}
export declare class VerifyMobileLinkOtpDto {
    mobile: string;
    otp: string;
    password?: string;
}
export declare class FirebaseMobileLinkDto {
    idToken: string;
    password?: string;
}
export declare class CompleteOtpRegistrationDto {
    mobile: string;
    name?: string;
    role: 'CUSTOMER' | 'FARMER' | 'GARDENER';
    roles?: ('CUSTOMER' | 'FARMER' | 'GARDENER')[];
    portal?: 'CLIENT' | 'PARTNER' | 'ADMIN';
    termsAccepted?: boolean;
    pincode?: string;
    state?: string;
    district?: string;
    village?: string;
    postOffice?: string;
    gpsLat?: number;
    gpsLng?: number;
    gpsLocationName?: string;
    password?: string;
    referralCode?: string;
}
export declare class SendMobileOtpDto {
    mobile: string;
}
export declare class VerifyMobileOtpDto {
    mobile: string;
    otp: string;
}
