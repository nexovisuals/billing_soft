import { Response } from 'express';
import { z } from 'zod';
import prisma from '../prisma.js';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { StockMovementType } from '@prisma/client';

const receiptSchema = z.object({
  companyId: z.string().optional().nullable(),
  materialId: z.string().optional().nullable(),
  materialName: z.string().optional(),
  productNumber: z.string().optional().nullable(),
  drawingNumber: z.string().optional().nullable(),
  partNumber: z.string().optional().nullable(),
  hsnSacCode: z.string().optional().nullable(),
  rate: z.number().min(0).optional(),
  gstRate: z.number().min(0).max(100).optional(),
  quantity: z.number().min(0.001, 'Quantity must be greater than 0'),
  uom: z.string().min(1).optional(),
  challanNumber: z.string().optional().nullable(), // Customer delivery note number
  vehicleNumber: z.string().optional().nullable(),
  receiptDate: z.string().optional(),
  remarks: z.string().optional().nullable(),
});

const movementSchema = z.object({
  companyId: z.string().min(1, 'Company is required'),
  materialId: z.string().optional().nullable(),
  movementType: z.enum([
    'INWARD_RECEIPT',
    'ISSUED_MACHINING',
    'RETURNED_FINISHED',
    'RETURNED_RAW',
    'SCRAP_WASTAGE',
    'ADJUSTMENT',
  ]),
  quantityIn: z.number().min(0).default(0),
  quantityOut: z.number().min(0).default(0),
  uom: z.string().optional().nullable(),
  referenceDcId: z.string().optional().nullable(),
  remarks: z.string().optional().nullable(),
});

// Helper: Get current company balance
async function getCompanyCurrentBalance(companyId: string): Promise<number> {
  const lastEntry = await prisma.companyStockLedger.findFirst({
    where: { companyId },
    orderBy: { createdAt: 'desc' },
  });
  return lastEntry ? Number(lastEntry.balance) : 0;
}

// POST /api/stock/receipts - Record customer raw material arrival
export async function createRawMaterialReceipt(req: AuthRequest, res: Response): Promise<void> {
  try {
    const parseResult = receiptSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.errors[0].message });
      return;
    }

    const data = parseResult.data;

    let linkedMaterial: any = null;
    if (data.materialId) {
      linkedMaterial = await prisma.material.findUnique({ where: { id: data.materialId } });
    }

    const resolvedCompanyId = data.companyId || linkedMaterial?.companyId;
    if (!resolvedCompanyId) {
      res.status(400).json({ error: 'Company is required' });
      return;
    }

    // Verify company exists
    const company = await prisma.company.findUnique({ where: { id: resolvedCompanyId } });
    if (!company) {
      res.status(404).json({ error: 'Company not found' });
      return;
    }

    const resolvedMaterialName = data.materialName || linkedMaterial?.productName;
    if (!resolvedMaterialName) {
      res.status(400).json({ error: 'Material name is required' });
      return;
    }

    const resolvedProductNumber = data.productNumber ?? linkedMaterial?.productNumber ?? null;
    const resolvedDrawingNumber = data.drawingNumber ?? linkedMaterial?.drawingNumber ?? null;
    const resolvedPartNumber = data.partNumber ?? linkedMaterial?.partNumber ?? null;
    const resolvedHsnSacCode = data.hsnSacCode ?? linkedMaterial?.hsnSacCode ?? null;
    const resolvedUom = data.uom || linkedMaterial?.uom || 'nos';
    const resolvedRate = data.rate !== undefined ? Number(data.rate) : Number(linkedMaterial?.rate || 0);
    const resolvedGstRate = data.gstRate !== undefined ? Number(data.gstRate) : Number(linkedMaterial?.gstRate ?? 18);

    const subtotal = Math.round(data.quantity * resolvedRate * 100) / 100;
    const gstAmount = Math.round(subtotal * (resolvedGstRate / 100) * 100) / 100;
    const totalAmount = Math.round((subtotal + gstAmount) * 100) / 100;

    const receiptDate = data.receiptDate ? new Date(data.receiptDate) : new Date();

    // 1. Create Receipt Entry
    const receipt = await prisma.rawMaterialReceipt.create({
      data: {
        companyId: resolvedCompanyId,
        materialId: data.materialId || null,
        materialName: resolvedMaterialName,
        productNumber: resolvedProductNumber,
        drawingNumber: resolvedDrawingNumber,
        partNumber: resolvedPartNumber,
        hsnSacCode: resolvedHsnSacCode,
        rate: resolvedRate,
        gstRate: resolvedGstRate,
        gstAmount,
        totalAmount,
        quantity: data.quantity,
        uom: resolvedUom,
        challanNumber: data.challanNumber || null,
        vehicleNumber: data.vehicleNumber || null,
        receiptDate,
        remarks: data.remarks || null,
      },
      include: {
        company: { select: { id: true, name: true } },
        material: { select: { id: true, productName: true, productNumber: true, drawingNumber: true, partNumber: true, hsnSacCode: true } },
      },
    });

    // 2. Automatically update Company Stock Ledger
    const currentBalance = await getCompanyCurrentBalance(resolvedCompanyId);
    const newBalance = currentBalance + data.quantity;

    await prisma.companyStockLedger.create({
      data: {
        companyId: resolvedCompanyId,
        materialId: data.materialId || null,
        movementType: StockMovementType.INWARD_RECEIPT,
        quantityIn: data.quantity,
        quantityOut: 0,
        balance: newBalance,
        remarks: `Customer DC: ${data.challanNumber || 'N/A'} • Material: ${resolvedMaterialName} (${resolvedUom})${
          data.remarks ? ' • ' + data.remarks : ''
        }`,
      },
    });

    // 3. Audit Log
    await prisma.auditLog.create({
      data: {
        entityType: 'STOCK_RECEIPT',
        entityId: receipt.id,
        action: 'CREATE',
        changedBy: req.user?.username || 'admin',
        newValues: receipt as any,
      },
    });

    res.status(201).json({
      message: 'Raw material receipt recorded and stock ledger updated',
      receipt,
      newBalance,
    });
  } catch (error: any) {
    console.error('createRawMaterialReceipt error:', error);
    res.status(500).json({ error: 'Failed to record raw material receipt' });
  }
}

// DELETE /api/stock/receipts/:id
export async function deleteRawMaterialReceipt(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const receipt = await prisma.rawMaterialReceipt.findUnique({ where: { id } });
    if (!receipt) {
      res.status(404).json({ error: 'Receipt not found' });
      return;
    }

    // Revert balance in stock ledger
    const currentBalance = await getCompanyCurrentBalance(receipt.companyId);
    const newBalance = Math.max(0, currentBalance - Number(receipt.quantity));

    await prisma.companyStockLedger.create({
      data: {
        companyId: receipt.companyId,
        movementType: StockMovementType.ADJUSTMENT,
        quantityIn: 0,
        quantityOut: Number(receipt.quantity),
        balance: newBalance,
        remarks: `Reversal: Inward Receipt Deleted (${receipt.materialName} - ${receipt.quantity} ${receipt.uom})`,
      },
    });

    await prisma.rawMaterialReceipt.delete({ where: { id } });

    res.status(200).json({ message: 'Receipt deleted and stock ledger updated' });
  } catch (error: any) {
    console.error('deleteRawMaterialReceipt error:', error);
    res.status(500).json({ error: 'Failed to delete receipt' });
  }
}

// PUT /api/stock/receipts/:id - Edit Inward Receipt
export async function updateRawMaterialReceipt(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const receipt = await prisma.rawMaterialReceipt.findUnique({ where: { id } });
    if (!receipt) {
      res.status(404).json({ error: 'Receipt not found' });
      return;
    }

    const {
      companyId,
      materialId,
      materialName,
      productNumber,
      drawingNumber,
      partNumber,
      hsnSacCode,
      rate,
      gstRate,
      quantity,
      uom,
      challanNo,
      challanNumber,
      vehicleNo,
      vehicleNumber,
      receiptDate,
      remarks,
    } = req.body;

    let linkedMaterial: any = null;
    if (materialId) {
      linkedMaterial = await prisma.material.findUnique({ where: { id: materialId } });
    }

    const oldQty = Number(receipt.quantity);
    const newQty = quantity !== undefined ? Number(quantity) : oldQty;
    const targetCompanyId = companyId || linkedMaterial?.companyId || receipt.companyId;
    const targetRate = rate !== undefined ? Number(rate) : Number(linkedMaterial?.rate ?? receipt.rate ?? 0);
    const targetGstRate = gstRate !== undefined ? Number(gstRate) : Number(linkedMaterial?.gstRate ?? receipt.gstRate ?? 18);
    const subtotal = Math.round(newQty * targetRate * 100) / 100;
    const gstAmount = Math.round(subtotal * (targetGstRate / 100) * 100) / 100;
    const totalAmount = Math.round((subtotal + gstAmount) * 100) / 100;

    // Adjust ledger if quantity changed
    if (newQty !== oldQty || targetCompanyId !== receipt.companyId) {
      const currentBalance = await getCompanyCurrentBalance(receipt.companyId);
      const diff = newQty - oldQty;
      const updatedBal = Math.max(0, currentBalance + diff);

      await prisma.companyStockLedger.create({
        data: {
          companyId: targetCompanyId,
          materialId: materialId !== undefined ? materialId : receipt.materialId,
          movementType: StockMovementType.INWARD_RECEIPT,
          quantityIn: diff > 0 ? diff : 0,
          quantityOut: diff < 0 ? Math.abs(diff) : 0,
          balance: updatedBal,
          remarks: `Adjustment: Receipt #${id.substring(0, 8)} edited (${oldQty} -> ${newQty} ${uom || receipt.uom})`,
        },
      });
    }

    const finalChallan = challanNumber !== undefined ? challanNumber : challanNo;
    const finalVehicle = vehicleNumber !== undefined ? vehicleNumber : vehicleNo;

    const updated = await prisma.rawMaterialReceipt.update({
      where: { id },
      data: {
        companyId: targetCompanyId,
        materialId: materialId !== undefined ? materialId : receipt.materialId,
        materialName: materialName !== undefined ? materialName : (linkedMaterial?.productName ?? receipt.materialName),
        productNumber: productNumber !== undefined ? productNumber : (linkedMaterial?.productNumber ?? receipt.productNumber),
        drawingNumber: drawingNumber !== undefined ? drawingNumber : (linkedMaterial?.drawingNumber ?? receipt.drawingNumber),
        partNumber: partNumber !== undefined ? partNumber : (linkedMaterial?.partNumber ?? receipt.partNumber),
        hsnSacCode: hsnSacCode !== undefined ? hsnSacCode : (linkedMaterial?.hsnSacCode ?? receipt.hsnSacCode),
        rate: targetRate,
        gstRate: targetGstRate,
        gstAmount,
        totalAmount,
        quantity: newQty,
        uom: uom || linkedMaterial?.uom || receipt.uom,
        challanNumber: finalChallan !== undefined ? finalChallan : receipt.challanNumber,
        vehicleNumber: finalVehicle !== undefined ? finalVehicle : receipt.vehicleNumber,
        receiptDate: receiptDate ? new Date(receiptDate) : receipt.receiptDate,
        remarks: remarks !== undefined ? remarks : receipt.remarks,
      },
      include: {
        company: { select: { id: true, name: true } },
      },
    });

    res.status(200).json({
      message: 'Inward material receipt updated successfully',
      receipt: updated,
    });
  } catch (error: any) {
    console.error('updateRawMaterialReceipt error:', error);
    res.status(500).json({ error: 'Failed to update receipt' });
  }
}

// GET /api/stock/receipts - List recent receipts
export async function getRawMaterialReceipts(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { companyId, order } = req.query;
    const where: any = {};
    if (companyId && typeof companyId === 'string') {
      where.companyId = companyId;
    }

    const sortDir = order === 'asc' ? 'asc' : 'desc';

    const receipts = await prisma.rawMaterialReceipt.findMany({
      where,
      include: {
        company: { select: { id: true, name: true } },
        allocations: {
          include: {
            dc: { select: { id: true, dcNumber: true, dcDate: true } },
          },
        },
      },
      orderBy: [{ receiptDate: sortDir }, { createdAt: sortDir }],
      take: 150,
    });

    res.status(200).json({ receipts });
  } catch (error: any) {
    console.error('getRawMaterialReceipts error:', error);
    res.status(500).json({ error: 'Failed to fetch receipts' });
  }
}

// GET /api/stock/ledger - Get company-wise or workshop-wide stock ledger
export async function getCompanyLedger(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { companyId } = req.query;
    const where: any = {};
    if (companyId && typeof companyId === 'string' && companyId !== 'ALL') {
      where.companyId = companyId;
    }

    const ledger = await prisma.companyStockLedger.findMany({
      where,
      include: {
        company: { select: { name: true } },
        material: { select: { productName: true, partNumber: true } },
      },
      orderBy: { transactionDate: 'desc' },
      take: 200,
    });

    const currentBalance = companyId && typeof companyId === 'string' && companyId !== 'ALL'
      ? await getCompanyCurrentBalance(companyId)
      : 0;

    res.status(200).json({ ledger, currentBalance });
  } catch (error: any) {
    console.error('getCompanyLedger error:', error);
    res.status(500).json({ error: 'Failed to fetch stock ledger' });
  }
}

// GET /api/stock/summary - Consolidated company balances
export async function getStockSummary(req: AuthRequest, res: Response): Promise<void> {
  try {
    const companies = await prisma.company.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        receipts: {
          select: {
            quantity: true,
            uom: true,
            materialName: true,
          },
        },
        stockLedger: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { balance: true, transactionDate: true },
        },
        _count: {
          select: { receipts: true, challans: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    const summary = companies.map((c) => ({
      companyId: c.id,
      companyName: c.name,
      currentBalance: c.stockLedger[0] ? Number(c.stockLedger[0].balance) : 0,
      lastUpdated: c.stockLedger[0]?.transactionDate || null,
      receiptsCount: c._count.receipts,
      challansCount: c._count.challans,
      receipts: c.receipts.map((r) => ({
        quantity: Number(r.quantity),
        uom: r.uom,
        materialName: r.materialName,
      })),
    }));

    res.status(200).json({ summary });
  } catch (error: any) {
    console.error('getStockSummary error:', error);
    res.status(500).json({ error: 'Failed to fetch stock summary' });
  }
}

// POST /api/stock/movement - Record manual stock adjustment / scrap
export async function recordStockMovement(req: AuthRequest, res: Response): Promise<void> {
  try {
    const parseResult = movementSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.errors[0].message });
      return;
    }

    const data = parseResult.data;
    const currentBalance = await getCompanyCurrentBalance(data.companyId);

    // Negative stock protection
    if (data.quantityOut > currentBalance) {
      res.status(400).json({
        error: `Negative stock prevented! Requested outward quantity (${data.quantityOut} ${data.uom || 'units'}) exceeds current available balance (${currentBalance} ${data.uom || 'units'}).`,
      });
      return;
    }

    const newBalance = currentBalance + data.quantityIn - data.quantityOut;

    const unitTag = data.uom ? ` [${data.uom}]` : '';
    const entry = await prisma.companyStockLedger.create({
      data: {
        companyId: data.companyId,
        materialId: data.materialId || null,
        movementType: data.movementType,
        quantityIn: data.quantityIn,
        quantityOut: data.quantityOut,
        balance: newBalance,
        referenceDcId: data.referenceDcId || null,
        remarks: `${data.remarks ? data.remarks : ''}${unitTag}`.trim() || null,
      },
    });

    res.status(201).json({
      message: 'Stock movement recorded successfully',
      entry,
      newBalance,
    });
  } catch (error: any) {
    console.error('recordStockMovement error:', error);
    res.status(500).json({ error: 'Failed to record stock movement' });
  }
}

