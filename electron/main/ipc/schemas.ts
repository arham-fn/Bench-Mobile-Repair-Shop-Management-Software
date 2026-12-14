import { z } from 'zod';

export const idSchema = z.number().int().positive();

export const customerInputSchema = z.object({
  name: z.string().trim().min(1, 'Customer name is required.').max(120),
  phone: z.string().trim().max(40).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional()
});

export const sparePartInputSchema = z.object({
  name: z.string().trim().min(1, 'Part name is required.').max(120),
  category: z.string().trim().min(1).max(80),
  compatibleModel: z.string().trim().max(120).nullable().optional(),
  minStockThreshold: z.number().int().min(0).default(2),
  initialQuantity: z.number().int().min(0).optional(),
  initialUnitCost: z.number().min(0).optional()
});

export const partPurchaseInputSchema = z.object({
  partId: idSchema,
  quantity: z.number().int().positive('Quantity must be greater than zero.'),
  unitCost: z.number().min(0, 'Unit cost cannot be negative.'),
  supplier: z.string().trim().max(120).nullable().optional(),
  purchaseReference: z.string().trim().max(80).nullable().optional(),
  purchaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid purchase date.'),
  notes: z.string().trim().max(300).nullable().optional()
});

export const createDonorPhoneSchema = z.object({
  mobileBrand: z.string().trim().min(1, 'Mobile brand is required.').max(80),
  mobileModel: z.string().trim().min(1, 'Mobile model is required.').max(80),
  imeiOrSerial: z.string().trim().max(80).nullable().optional(),
  acquisitionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid acquisition date.'),
  acquisitionSource: z.string().trim().max(120).nullable().optional(),
  acquisitionCost: z.number().min(0),
  notes: z.string().trim().max(300).nullable().optional()
});

export const recoverPartSchema = z.object({
  donorPhoneId: idSchema,
  partId: idSchema,
  quantityRecovered: z.number().int().positive('Quantity must be greater than zero.'),
  conditionStatus: z.enum(['Tested', 'Untested', 'Faulty']),
  assignedUnitCost: z.number().min(0),
  dateRecovered: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid recovery date.'),
  notes: z.string().trim().max(300).nullable().optional()
});

export const stockAdjustSchema = z.object({
  partId: idSchema,
  quantityDelta: z.number().int().refine((n) => n !== 0, 'Adjustment cannot be zero.'),
  reason: z.string().trim().min(2, 'Reason is required for stock adjustments.').max(240)
});

export const repairStatusSchema = z.enum([
  'Received',
  'Diagnosing',
  'Waiting for Parts',
  'Repairing',
  'Ready for Delivery',
  'Delivered'
]);

export const repairPartInputSchema = z.object({
  partId: idSchema,
  sourceType: z.enum(['purchased', 'recovered']).optional(),
  sourceBatchId: idSchema.nullable().optional(),
  quantityRequired: z.number().int().min(0),
  quantityUsed: z.number().int().min(0)
});

export const createRepairInputSchema = z.object({
  customerId: idSchema,
  mobileBrand: z.string().trim().min(1, 'Mobile brand is required.').max(80),
  mobileModel: z.string().trim().min(1, 'Mobile model is required.').max(80),
  imei: z.string().trim().max(80).nullable().optional(),
  reportedIssue: z.string().trim().min(1, 'Reported issue is required.').max(500),
  diagnosisNotes: z.string().trim().max(1000).nullable().optional(),
  status: repairStatusSchema,
  estimatedCharges: z.number().min(0).optional(),
  repairCharges: z.number().min(0),
  initialPayment: z.number().min(0).optional(),
  estimatedCompletionDate: z.string().max(20).nullable().optional(),
  warrantyDays: z.number().int().min(0).optional(),
  parts: z.array(repairPartInputSchema).optional()
});

export const updateRepairInputSchema = z.object({
  id: idSchema,
  data: z.object({
    customerId: idSchema,
    mobileBrand: z.string().trim().min(1).max(80),
    mobileModel: z.string().trim().min(1).max(80),
    imei: z.string().trim().max(80).nullable().optional(),
    reportedIssue: z.string().trim().min(1).max(500),
    diagnosisNotes: z.string().trim().max(1000).nullable().optional(),
    status: repairStatusSchema,
    estimatedCharges: z.number().min(0).optional(),
    repairCharges: z.number().min(0),
    estimatedCompletionDate: z.string().max(20).nullable().optional(),
    warrantyDays: z.number().int().min(0).optional(),
    parts: z.array(repairPartInputSchema).optional()
  })
});

export const cancelRepairSchema = z.object({
  id: idSchema,
  reason: z.string().trim().min(2, 'Cancellation reason is required.').max(300),
  refundAmount: z.number().min(0),
  returnPartsToStock: z.boolean()
});

export const khataPaymentSchema = z.object({
  customerId: idSchema,
  repairId: idSchema.nullable(),
  amount: z.number().positive('Payment amount must be greater than zero.'),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid payment date.'),
  notes: z.string().trim().max(300).nullable().optional()
});

export const expenseCategorySchema = z.enum([
  'Rent',
  'Electricity',
  'Salaries',
  'Transportation',
  'Shop Supplies',
  'Miscellaneous'
]);

export const expenseInputSchema = z.object({
  description: z.string().trim().min(1, 'Description is required.').max(200),
  category: expenseCategorySchema,
  amount: z.number().min(0),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid expense date.'),
  notes: z.string().trim().max(300).nullable().optional()
});

export const manualCashbookSchema = z.object({
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date.'),
  direction: z.enum(['in', 'out']),
  description: z.string().trim().min(1, 'Description is required.').max(200),
  category: z.string().trim().min(1).max(80),
  amount: z.number().positive('Amount must be greater than zero.'),
  notes: z.string().trim().max(300).nullable().optional()
});

export const settingsPatchSchema = z.object({
  shopName: z.string().trim().min(1).max(120).optional(),
  shopPhone: z.string().trim().max(40).optional(),
  shopAddress: z.string().trim().max(240).optional(),
  currencyDisplay: z.string().trim().min(1).max(16).optional(),
  theme: z.enum(['blue', 'red', 'green', 'monochrome']).optional(),
  appearance: z.enum(['light', 'dark']).optional(),
  reducedMotion: z.boolean().optional(),
  backupDir: z.string().trim().min(1).max(300).optional()
});
