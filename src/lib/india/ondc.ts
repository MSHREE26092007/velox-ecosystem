export interface OndcProductInput {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  unit?: string | null;
  sku?: string | null;
  image_url?: string | null;
  stock_qty?: number | null;
  hsn_code?: string | null;
}

export interface OndcSellerInput {
  tenantId: string;
  businessName: string;
  description?: string | null;
  domain?: string;
  cityCode?: string;
  subscriberId: string;
  bppId?: string;
}

/**
 * Transforms live Velox catalog items into a valid ONDC / Beckn 1.2 on_search payload.
 * Pure function — usable in tests and API handlers without network credentials.
 */
export function buildOndcCatalogPayload(seller: OndcSellerInput, products: OndcProductInput[]) {
  const domain = seller.domain ?? 'ONDC:RET10';
  const cityCode = seller.cityCode ?? 'std:044';
  const bppId = seller.bppId ?? seller.subscriberId;

  return {
    context: {
      domain,
      action: 'on_search',
      country: 'IND',
      city: cityCode,
      core_version: '1.2.0',
      bpp_id: bppId,
      bpp_uri: `https://${bppId}/api/india/ondc`,
      transaction_id: `velox-${seller.tenantId.slice(0, 8)}-${Date.now()}`,
      message_id: `msg-${Date.now()}`,
      timestamp: new Date().toISOString(),
    },
    message: {
      catalog: {
        'bpp/descriptor': {
          name: seller.businessName,
          short_desc: seller.description ?? seller.businessName,
        },
        'bpp/providers': [
          {
            id: seller.tenantId,
            descriptor: {
              name: seller.businessName,
              short_desc: seller.description ?? seller.businessName,
            },
            items: products.map((p) => ({
              id: p.sku || p.id,
              descriptor: {
                name: p.name,
                short_desc: p.description ?? p.name,
                images: p.image_url ? [p.image_url] : [],
              },
              price: {
                currency: 'INR',
                value: Number(p.price).toFixed(2),
                maximum_value: Number(p.price).toFixed(2),
              },
              quantity: {
                unitized: {
                  measure: {
                    unit: p.unit || 'unit',
                    value: '1',
                  },
                },
                available: {
                  count: String(typeof p.stock_qty === 'number' ? Math.max(0, p.stock_qty) : 99),
                },
              },
              tags: p.hsn_code
                ? [
                    {
                      code: 'hsn',
                      list: [{ code: 'code', value: p.hsn_code }],
                    },
                  ]
                : [],
            })),
          },
        ],
      },
    },
  };
}
