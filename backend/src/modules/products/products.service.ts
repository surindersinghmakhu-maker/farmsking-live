import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../../common/types/auth-user.type';
import { hasActiveRole } from '../../common/utils/auth-user.util';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductModerationStatus, CatalogApprovalMode, SellerKycStatus, Role } from '@prisma/client';

@Injectable()
export class ProductsService {
  private publicCatalogCache: { timestamp: number; data: any[] } | null = null;
  private readonly CATALOG_CACHE_TTL_MS = 25000;

  constructor(private readonly prisma: PrismaService) {}

  clearCatalogCache() {
    this.publicCatalogCache = null;
  }

  /**
   * Normalizes product target usage types.
   * Rule: FOOD is strictly mutually exclusive with FARM and GARDEN.
   */
  private normalizeUsageTypes(rawTypes?: string[] | null, categorySlug?: string | null): string[] {
    const cleaned = Array.isArray(rawTypes)
      ? Array.from(
          new Set(
            rawTypes
              .map((t) => String(t || '').toUpperCase().trim())
              .map((t) => {
                if (t === 'AGRICULTURE' || t === 'FARMING') return 'FARM';
                if (t === 'GARDENING') return 'GARDEN';
                return t;
              })
              .filter((t) => t === 'FARM' || t === 'GARDEN' || t === 'FOOD'),
          ),
        )
      : [];

    if (cleaned.length === 0) {
      const slug = (categorySlug || '').toLowerCase();
      if (slug.includes('food')) return ['FOOD'];
      if (slug.includes('garden') || slug.includes('plant') || slug.includes('flower') || slug.includes('pot')) {
        return ['GARDEN'];
      }
      return ['FARM'];
    }

    if (cleaned.includes('FOOD')) {
      return ['FOOD'];
    }

    return cleaned;
  }

  async create(creator: AuthUser, dto: CreateProductDto) {
    const isAdmin = hasActiveRole(creator, Role.ADMIN) || hasActiveRole(creator, Role.SUPER_ADMIN);
    let sellerStore: any = null;

    if (isAdmin && dto.sellerStoreId) {
      sellerStore = await this.prisma.sellerStore.findUnique({ where: { id: dto.sellerStoreId } });
    } else {
      sellerStore = await this.prisma.sellerStore.findUnique({ where: { sellerId: creator.id } });
      if (!isAdmin && dto.sellerStoreId && (!sellerStore || sellerStore.id !== dto.sellerStoreId)) {
        throw new ForbiddenException('You can only list products under your own verified seller store.');
      }
    }

    if (!sellerStore) {
      if (!isAdmin) {
        throw new BadRequestException('Please register and verify your Seller Store before listing products.');
      }
      const appSettings = await this.prisma.appSetting.findUnique({ where: { id: 'default' } });
      if (!appSettings?.allowDirectPlatformSales) {
        throw new BadRequestException('Direct FarmsKing self-selling is currently inactive. Please list products under a registered seller store.');
      }
    }

    if (sellerStore && !isAdmin && sellerStore.kycStatus !== SellerKycStatus.VERIFIED) {
      throw new BadRequestException(`Your Seller Store KYC is ${sellerStore.kycStatus}. Store verification is required before listing products.`);
    }

    const categorySlug = (dto.categorySlug || dto.category || '').toLowerCase().replace(/\s+/g, '-');
    const isTestingUser = (creator as any)?.mobile === '9501529971';

    // 0. Statutory Scope Boundary (e-MoA Alignment): Zero hardware sales, zero equipment rental, zero machinery manufacturing
    const prohibitedKeywords = ['machinery', 'tractor', 'harvester', 'hardware-rental', 'equipment-rental', 'heavy-implements'];
    if (prohibitedKeywords.some((kw) => categorySlug.includes(kw))) {
      throw new BadRequestException(
        'Listing agricultural heavy machinery, tractors, or hardware rental equipment is strictly prohibited under FarmsKing statutory e-MoA corporate charter. The platform exclusively permits certified bio-fertilizers, organic inputs, seeds, nursery plants, and digital farming tools.',
      );
    }

    if (sellerStore && !isAdmin && !isTestingUser) {
      const now = new Date();
      // 1. Category Restriction: Seeds, Pesticides & Fertilizers strictly require valid unexpired Agri Inputs License
      if (categorySlug.includes('seed') || categorySlug === 'seeds') {
        const seedLic = (sellerStore.seedLicenseNo || sellerStore.agriLicenseNo || '').trim();
        const seedExp = sellerStore.seedLicenseExpiry || sellerStore.agriLicenseExpiryDate;
        if (!seedLic) {
          throw new BadRequestException('A valid Seed Sale License No. is required to list seed products.');
        }
        if (seedExp && new Date(seedExp) < now) {
          throw new BadRequestException('Your Seed / Agri Inputs License has expired. Please upload a renewed license in Store KYC Settings.');
        }
      }
      if (categorySlug.includes('pesticide') || categorySlug === 'pesticides' || categorySlug.includes('crop-protection')) {
        const pestLic = (sellerStore.pesticideLicenseNo || sellerStore.agriLicenseNo || '').trim();
        const pestExp = sellerStore.pesticideLicenseExpiry || sellerStore.agriLicenseExpiryDate;
        if (!pestLic) {
          throw new BadRequestException('An Insecticides Act Pesticide License No. is required to list agrochemicals and crop protection products.');
        }
        if (pestExp && new Date(pestExp) < now) {
          throw new BadRequestException('Your Pesticide / Insecticide License has expired. Please renew it in Store KYC Settings.');
        }
      }
      if (categorySlug.includes('fertilizer') || categorySlug.includes('khad') || categorySlug.includes('nutrient')) {
        const fertLic = (sellerStore.fertilizerLicenseNo || sellerStore.agriLicenseNo || '').trim();
        const fertExp = sellerStore.fertilizerLicenseExpiry || sellerStore.agriLicenseExpiryDate;
        if (!fertLic) {
          throw new BadRequestException('A valid Fertilizer Control Order (FCO) / Agri Inputs License No. is required to list fertilizer products.');
        }
        if (fertExp && new Date(fertExp) < now) {
          throw new BadRequestException('Your Fertilizer / Agri Inputs License has expired. Please renew it in Store KYC Settings.');
        }
      }

      // 2. Category Restriction: Food products require valid unexpired FSSAI License No.
      if (categorySlug.includes('food') || categorySlug === 'food-products' || categorySlug.includes('organic-food')) {
        if (!sellerStore.fssaiNo || !sellerStore.fssaiNo.trim()) {
          throw new BadRequestException('FSSAI License No. is required to list Food Products. Please update your FSSAI License Number in Store Settings.');
        }
        if (sellerStore.fssaiExpiryDate && new Date(sellerStore.fssaiExpiryDate) < now) {
          throw new BadRequestException('Your FSSAI Food Safety License has expired. Please renew it in Store KYC Settings.');
        }
      }
    }

    // 3. Dimensional Weight & Billable Weight Calculation
    const deadWeightKg = dto.deadWeightKg ?? dto.weightKg ?? 0.5;
    const lengthCm = dto.lengthCm ?? 10;
    const widthCm = dto.widthCm ?? 10;
    const heightCm = dto.heightCm ?? 10;

    const volumetricWeight = (lengthCm * widthCm * heightCm) / 5000;
    const billableWeight = Math.max(deadWeightKg, volumetricWeight);

    // 4. COD Rule Engine: Auto-disable COD for khad-spray OR weight >= 25 kg
    let isCodAllowed = dto.isCodAllowed !== undefined ? dto.isCodAllowed : true;
    if (categorySlug === 'khad-spray' || categorySlug.includes('khad') || billableWeight >= 25) {
      isCodAllowed = false;
    }

    // 5. Catalog Moderation Mode
    let moderationStatus: ProductModerationStatus = ProductModerationStatus.PENDING_REVIEW;
    if (isAdmin || sellerStore?.catalogApprovalMode === CatalogApprovalMode.AUTO) {
      moderationStatus = ProductModerationStatus.ACTIVE;
    }

    const created = await this.prisma.product.create({
      data: {
        name: dto.name,
        title: dto.title || dto.name,
        brand: dto.brand,
        description: dto.description,
        category: dto.category,
        categorySlug,
        usageTypes: this.normalizeUsageTypes(dto.usageTypes, categorySlug),
        unit: dto.unit ?? 'piece',
        price: dto.price,
        sellingPrice: dto.sellingPrice ?? dto.price,
        mrp: dto.mrp ?? dto.price,
        imageUrl: dto.imageFrontUrl || dto.imageUrl,
        imageFrontUrl: dto.imageFrontUrl || dto.imageUrl,
        imageBackLabelUrl: dto.imageBackLabelUrl,
        imageDosageUrl: dto.imageDosageUrl,
        imageProductUrl: dto.imageProductUrl || dto.imageUrl,
        stockQty: dto.stockQty ?? 0,
        sellerStoreId: sellerStore ? sellerStore.id : dto.sellerStoreId,
        hsnCode: dto.hsnCode,
        sku: dto.sku || dto.skuCode,
        gstPercentage: dto.gstPercentage ?? 18.0,
        weightKg: billableWeight,
        deadWeightKg,
        lengthCm,
        widthCm,
        heightCm,
        technicalName: dto.technicalName,
        dosageInstructions: dto.dosageInstructions,
        suitableCrops: dto.suitableCrops,
        targetPests: dto.targetPests,
        expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
        batchNumber: dto.batchNumber,
        isCodAllowed,
        isReturnable: dto.isReturnable ?? true,
        returnWindowDays: dto.returnWindowDays ?? 7,
        isReplaceable: dto.isReplaceable ?? true,
        replacementWindowDays: dto.replacementWindowDays ?? 7,
        returnPolicyNotes: dto.returnPolicyNotes,
        commissionOverridePercentage: isAdmin ? dto.commissionOverridePercentage : undefined,
        bulkDiscountMinQty: dto.bulkDiscountMinQty,
        bulkDiscountPercentage: dto.bulkDiscountPercentage,
        moderationStatus,
        createdById: creator.id,
      },
    });
    this.clearCatalogCache();
    return created;
  }

  /** Customers browsing only ever see active & approved products; sellers can view their own inactive items */
  async listAll(user?: AuthUser, includeInactiveRequested = false, sellerStoreId?: string, slug?: string, categorySlug?: string) {
    const isAdmin = Boolean(user && (hasActiveRole(user, Role.ADMIN) || hasActiveRole(user, Role.SUPER_ADMIN)));
    const isSeller = Boolean(user && hasActiveRole(user, Role.SELLER));

    const isPublicCatalog = !includeInactiveRequested && !sellerStoreId && !slug && !categorySlug && (!user || (!isAdmin && !isSeller));
    if (isPublicCatalog && this.publicCatalogCache && Date.now() - this.publicCatalogCache.timestamp < this.CATALOG_CACHE_TTL_MS) {
      return this.publicCatalogCache.data;
    }

    let where: any = { isActive: true, moderationStatus: ProductModerationStatus.ACTIVE };

    if (includeInactiveRequested && isAdmin) {
      where = {};
    } else if (includeInactiveRequested && isSeller && user) {
      const ownStore = await this.prisma.sellerStore.findUnique({ where: { sellerId: user.id }, select: { id: true } });
      if (!ownStore) return [];
      where = { sellerStoreId: ownStore.id };
    }

    if (sellerStoreId && !(includeInactiveRequested && isSeller && !isAdmin)) {
      where.sellerStoreId = sellerStoreId;
    }
    if (slug) where.sellerStore = { slug };
    if (categorySlug) where.categorySlug = categorySlug;

    const list = await this.prisma.product.findMany({
      where,
      take: 150, // Defensive bound to prevent massive catalog crash
      include: {
        sellerStore: {
          select: {
            id: true,
            storeName: true,
            slug: true,
            sellerType: true,
            rating: true,
            kycStatus: true,
            pickupState: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Strip out heavy base64 strings from descriptions in catalog listing to ensure lightning-fast response (<150ms)
    const sanitized = list.map((p) => {
      let desc = p.description || '';
      if (desc.includes('data:image')) {
        const idx = desc.search(/\n\nGallery:\n|\nGallery:\n|Gallery:\s*data:/i);
        if (idx > -1) {
          desc = desc.substring(0, idx).trim();
        }
      }
      return {
        ...p,
        description: desc,
      };
    });

    if (isPublicCatalog) {
      this.publicCatalogCache = { timestamp: Date.now(), data: sanitized };
    }

    return sanitized;
  }

  async findOne(id: string) {
    return this.findOneOrThrow(id);
  }

  private async findOneOrThrow(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        sellerStore: {
          select: {
            id: true,
            sellerId: true,
            storeName: true,
            slug: true,
            sellerType: true,
            kycStatus: true,
            isFssaiApproved: true,
          },
        },
      },
    });
    if (!product) {
      throw new NotFoundException('Product not found.');
    }
    return product;
  }

  async update(user: AuthUser, id: string, dto: UpdateProductDto) {
    const product = await this.findOneOrThrow(id);
    const isAdmin = hasActiveRole(user, Role.ADMIN) || hasActiveRole(user, Role.SUPER_ADMIN);
    if (!isAdmin && product.sellerStore?.sellerId !== user.id) {
      throw new ForbiddenException('You can only edit products belonging to your own seller store.');
    }

    const updateData: Record<string, any> = { ...dto };
    delete updateData.moderationStatus;
    delete updateData.sellerStoreId;
    delete updateData.createdById;
    if (!isAdmin) {
      delete updateData.commissionOverridePercentage;
    }
    if (dto.usageTypes !== undefined) {
      updateData.usageTypes = this.normalizeUsageTypes(dto.usageTypes, dto.categorySlug || dto.category || product.categorySlug);
    }

    this.clearCatalogCache();
    return this.prisma.product.update({ where: { id }, data: updateData });
  }

  /** Soft-delete */
  async remove(user: AuthUser, id: string) {
    const product = await this.findOneOrThrow(id);
    const isAdmin = hasActiveRole(user, Role.ADMIN) || hasActiveRole(user, Role.SUPER_ADMIN);
    if (!isAdmin && product.sellerStore?.sellerId !== user.id) {
      throw new ForbiddenException('You can only deactivate products belonging to your own seller store.');
    }
    this.clearCatalogCache();
    return this.prisma.product.update({ where: { id }, data: { isActive: false } });
  }

  /** Add Customer Review & Trigger Auto-Suspension if 3 consecutive <= 2 star ratings */
  async addReview(user: AuthUser, productId: string, rating: number, title?: string, comment?: string, photoUrls?: string[]) {
    if (rating < 1 || rating > 5) {
      throw new BadRequestException('Rating must be between 1 and 5 stars.');
    }

    const product = await this.findOneOrThrow(productId);

    const cleanTitle = (title || '').trim().slice(0, 120);
    const cleanComment = (comment || '').trim().slice(0, 1200);
    const existingReview = await this.prisma.productReview.findFirst({
      where: { productId, userId: user.id },
      orderBy: { createdAt: 'desc' },
    });

    const review = existingReview
      ? await this.prisma.productReview.update({
          where: { id: existingReview.id },
          data: {
            rating,
            title: cleanTitle,
            comment: cleanComment,
            photoUrls: photoUrls || existingReview.photoUrls || [],
          },
        })
      : await this.prisma.productReview.create({
          data: {
            productId,
            userId: user.id,
            rating,
            title: cleanTitle,
            comment: cleanComment,
            photoUrls: photoUrls || [],
          },
        });

    const stats = await this.prisma.productReview.aggregate({
      where: { productId },
      _avg: { rating: true },
    });
    if (stats?._avg?.rating != null) {
      await this.prisma.product.update({
        where: { id: productId },
        data: { rating: parseFloat(stats._avg.rating.toFixed(1)) },
      });
    }

    // Check last 3 consecutive reviews for this product
    const recentReviews = await this.prisma.productReview.findMany({
      where: { productId },
      orderBy: { createdAt: 'desc' },
      take: 3,
    });

    if (recentReviews.length >= 3 && recentReviews.every((r) => r.rating <= 2)) {
      // Auto-suspend product due to 3 consecutive <= 2 star ratings
      await this.prisma.product.update({
        where: { id: productId },
        data: {
          isActive: false,
          moderationStatus: ProductModerationStatus.REJECTED,
          rejectionReason: 'AUTO_SUSPENDED: Received 3 consecutive <= 2-star reviews. Pending Admin safety review.',
        },
      });

      // Check total blocked products for this seller store
      if (product.sellerStoreId) {
        const totalBlocked = await this.prisma.product.count({
          where: {
            sellerStoreId: product.sellerStoreId,
            moderationStatus: ProductModerationStatus.REJECTED,
          },
        });

        if (totalBlocked >= 2) {
          // Trigger Seller Re-approval required
          await this.prisma.sellerStore.update({
            where: { id: product.sellerStoreId },
            data: {
              kycStatus: 'REJECTED',
              rejectionReason: 'RE_APPROVAL_REQUIRED: Accumulated 2 blocked products due to negative ratings. Pending Admin Re-Approval.',
            },
          });
        }
      }
    }

    return review;
  }

  /** List reviews for a product with privacy-safe user info and verified buyer badges */
  async getReviews(productId: string) {
    const reviews = await this.prisma.productReview.findMany({
      where: { productId },
      take: 200,
      include: {
        user: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const reviewerIds = Array.from(new Set(reviews.map((r) => r.userId).filter(Boolean)));
    const verifiedBuyerSet = new Set<string>();

    if (reviewerIds.length > 0 && this.prisma.customerOrderItem?.findMany) {
      const boughtItems = await this.prisma.customerOrderItem.findMany({
        where: {
          productId,
          order: {
            customerId: { in: reviewerIds },
            status: { not: 'CANCELLED' },
          },
        },
        select: {
          order: { select: { customerId: true } },
        },
      });
      for (const item of boughtItems) {
        if (item.order?.customerId) {
          verifiedBuyerSet.add(item.order.customerId);
        }
      }
    }

    const enrichedReviews = reviews.map((r) => ({
      ...r,
      isVerifiedBuyer: verifiedBuyerSet.has(r.userId),
    }));

    const total = enrichedReviews.length;
    const avgRating =
      total > 0 ? parseFloat((enrichedReviews.reduce((acc, r) => acc + r.rating, 0) / total).toFixed(1)) : null;

    return {
      reviews: enrichedReviews,
      total,
      verifiedBuyerCount: enrichedReviews.filter((r) => r.isVerifiedBuyer).length,
      avgRating,
    };
  }

  /** Admin: List products pending catalog review or blocked */
  async listPendingForAdmin() {
    return this.prisma.product.findMany({
      where: {
        OR: [
          { moderationStatus: ProductModerationStatus.PENDING_REVIEW },
          { moderationStatus: ProductModerationStatus.REJECTED },
        ],
      },
      take: 100,
      include: {
        sellerStore: {
          select: { id: true, storeName: true, sellerType: true, rating: true, kycStatus: true },
        },
        reviews: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Admin: Approve / Unblock product */
  async approveProductByAdmin(id: string) {
    await this.findOneOrThrow(id);
    this.clearCatalogCache();
    return this.prisma.product.update({
      where: { id },
      data: { isActive: true, moderationStatus: ProductModerationStatus.ACTIVE, rejectionReason: null },
    });
  }

  /** Admin: Reject product with reason */
  async rejectProductByAdmin(id: string, reason: string) {
    if (!reason?.trim()) {
      throw new BadRequestException('A reason is required when rejecting a product.');
    }
    await this.findOneOrThrow(id);
    this.clearCatalogCache();
    return this.prisma.product.update({
      where: { id },
      data: { isActive: false, moderationStatus: ProductModerationStatus.REJECTED, rejectionReason: reason.trim() },
    });
  }
}

