import fs from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import Plan from '../models/Plan.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export const planIdMapping = {
    'Salary (Basic) ITR': 'salary-basic-itr',
    'Salary (Premium)': 'salary-premium',
    'Capital Gain': 'capital-gain',
    'Foreign / NRI Income': 'nri-income',
    'Business & Profession': 'business-profession',
    'F&O Trading': 'fo-trading',
    'House Property': 'house-property',
    'Crypto Trading': 'crypto-trading',
    'HUF Filing': 'huf-filing',
    'GST Registration': 'gst-registration',
    'HUF Registration': 'huf-registration',
    'Company Registration': 'company-registration',
    'LLP Registration': 'llp-registration',
    'GST Return Filing': 'gst-filing',
    'Form 26QB Filing – TDS on Property Purchase': 'tds-filing',
    'PF & ESIC Registration': 'pf-esic',
    'Test Production Plan': 'test-production-plan',
    'ROC Filing': 'roc-filing',
    'Digital Signature Certificate (DSC)': 'dsc',
    'Startup India Registration': 'startup-india-registration',
    'Annual Compliance Filing': 'annual-compliance-filing',
};

export const planCatalog = [
    { name: 'Salary (Basic) ITR', features: ['ITR-1', 'Salary Income', 'Standard Deductions'], type: 'Basic', formType: 'ITR1' },
    { name: 'Salary (Premium)', features: ['ITR-2', 'Multiple Income Sources', 'House Property'], type: 'Premium', formType: 'ITR2' },
    { name: 'Capital Gain', features: ['LTCG & STCG', 'Stock Market Gains', 'Property Sales'], type: 'Premium', formType: 'ITR2' },
    { name: 'Foreign / NRI Income', features: ['NRI Tax Filing', 'Foreign Income', 'DTAA Benefits'], type: 'Premium', formType: 'ITR2' },
    { name: 'Business & Profession', features: ['ITR-3/ITR-4', 'Business Income', 'Professional Income'], type: 'Business', formType: 'ITR3' },
    { name: 'F&O Trading', features: ['F&O Trading Income', 'Speculative Income', 'Loss Carry Forward'], type: 'Business', formType: 'ITR3' },
    { name: 'House Property', features: ['Rental Income', 'Property Tax Deductions', 'Home Loan Interest'], type: 'Business', formType: 'ITR2' },
    { name: 'Crypto Trading', features: ['Crypto Trading Income', 'VDA Classification', 'TDS Compliance'], type: 'Business', formType: 'ITR2' },
    { name: 'HUF Filing', features: ['HUF Income', 'Family Business', 'Property Income'], type: 'Business', formType: 'ITR3' },
    { name: 'GST Registration', features: ['Online GST Registration', 'Document Preparation', 'GSTIN Certificate'], type: 'Business', formType: 'OTHER' },
    { name: 'HUF Registration', features: ['HUF Deed Preparation', 'PAN Application', 'Legal Documentation'], type: 'Business', formType: 'OTHER' },
    { name: 'Company Registration', features: ['ROC Filing', 'Certificate of Incorporation', 'Digital Signatures'], type: 'Business', formType: 'OTHER' },
    { name: 'LLP Registration', features: ['LLP Agreement', 'ROC Registration', 'Compliance Setup'], type: 'Business', formType: 'OTHER' },
    { name: 'GST Return Filing', features: ['GSTR-1 Filing', 'GSTR-3B Filing', 'Input Tax Credit'], type: 'Business', formType: 'GST' },
    { name: 'Form 26QB Filing – TDS on Property Purchase', features: ['TDS Return Filing', 'Certificate Generation', 'Compliance Tracking'], type: 'Business', formType: 'OTHER' },
    { name: 'PF & ESIC Registration', features: ['PF Registration', 'ESIC Registration', 'Monthly Returns'], type: 'Business', formType: 'OTHER' },
    { name: 'ROC Filing', features: ['Form 11', 'Form 8', 'MGT-7A', 'AOC-4', 'ADT-1'], type: 'Business', formType: 'OTHER' },
    { name: 'Digital Signature Certificate (DSC)', features: ['Class 3 DSC', 'Validity up to 2 Years'], type: 'Business', formType: 'OTHER' },
    { name: 'Startup India Registration', features: ['DPIIT Startup Recognition', 'Startup India Portal'], type: 'Business', formType: 'OTHER' },
    { name: 'Test Production Plan', features: ['Production Test', 'Real Payment Verification'], type: 'Basic', formType: 'OTHER' },
    { name: 'Annual Compliance Filing', features: ['Annual ROC Compliance Management', 'AOC-4 Filing', 'MGT-7 Filing'], type: 'Business', formType: 'OTHER' },
];

export const loadPlansConfig = () => {
    const plansConfigPath = join(__dirname, '../../client/src/data/plansConfig.json');
    return JSON.parse(fs.readFileSync(plansConfigPath, 'utf8'));
};

export const resolvePlanPrice = (plan, { serviceId, billingCycle } = {}) => {
    if (billingCycle === 'yearly') {
        if (plan?.yearlyPrice) {
            return plan.yearlyPrice;
        }
        try {
            const plansConfig = loadPlansConfig();
            const configKey = planIdMapping[plan?.name] || serviceId;
            const config = configKey ? plansConfig[configKey] : null;
            if (config?.yearlyPrice) {
                return config.yearlyPrice;
            }
        } catch {
            // In standalone server deployments (e.g., Vercel), client/plansConfig.json may not be bundled.
        }
    }
    return plan.price;
};

export const getConfiguredPlans = () => {
    const plansConfig = loadPlansConfig();
    return planCatalog.map((plan) => {
        const id = planIdMapping[plan.name];
        const config = id ? plansConfig[id] : null;
        return {
            ...plan,
            price: config ? config.price : 0,
            yearlyPrice: config?.yearlyPrice ?? null,
        };
    });
};

/**
 * Non-destructive sync: updates prices of existing plans and inserts any missing plans
 * from plansConfig.json without breaking existing Purchase.planId references.
 */
export const syncPlansWithDB = async () => {
    const plansConfig = loadPlansConfig();
    const existingPlans = await Plan.find();
    const existingByName = new Map(existingPlans.map((p) => [p.name, p]));

    let updatedCount = 0;
    let createdCount = 0;

    for (const template of planCatalog) {
        const id = planIdMapping[template.name];
        const config = id ? plansConfig[id] : null;
        if (!config) continue;

        const existing = existingByName.get(template.name);
        const targetYearlyPrice = config.yearlyPrice ?? null;
        if (existing) {
            let changed = false;
            if (existing.price !== config.price) {
                existing.price = config.price;
                changed = true;
            }
            if ((existing.yearlyPrice ?? null) !== targetYearlyPrice) {
                existing.yearlyPrice = targetYearlyPrice;
                changed = true;
            }
            if (changed) {
                await existing.save();
                updatedCount++;
            }
        } else {
            await Plan.create({ ...template, price: config.price, yearlyPrice: targetYearlyPrice });
            createdCount++;
        }
    }

    console.log(
        `Database plans synchronized with plansConfig.json (${updatedCount} updated, ${createdCount} created)`
    );
    return { updatedCount, createdCount };
};
