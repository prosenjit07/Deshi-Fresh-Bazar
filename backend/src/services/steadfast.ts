export interface SteadfastCreateOrderPayload {
  invoice: string;
  recipient_name: string;
  recipient_phone: string;
  recipient_address: string;
  recipient_email?: string;
  alternative_phone?: string;
  item_description?: string;
  cod_amount: string | number;
  note?: string;
}

export interface SteadfastCreateOrderResponse {
  status: number;
  message: string;
  consignment_id: string;
  tracking_code: string;
  invoice: string;
}

export interface SteadfastStatusResponse {
  status: number;
  delivery_status: string;
}

type OrderStatus = "PENDING" | "PROCESSING" | "SHIPPED" | "DELIVERED" | "CANCELLED";

export class SteadfastService {
  private static get baseUrl() {
    return process.env.STEADFAST_BASE_URL || "https://portal.packzy.com/api/v1";
  }
  private static get apiKey() {
    return process.env.STEADFAST_API_KEY || "";
  }
  private static get secretKey() {
    return process.env.STEADFAST_SECRET_KEY || "";
  }

  private static getHeaders() {
    return {
      "api-key": this.apiKey,
      "secret-key": this.secretKey,
      "Content-Type": "application/json",
    };
  }

  public static mapStatus(steadfastStatus: string): OrderStatus {
    const status = steadfastStatus.toLowerCase();
    switch (status) {
      case "pending":
      case "in_review":
        return "PROCESSING";
      case "in_transit":
      case "dispatched":
        return "SHIPPED";
      case "delivered":
        return "DELIVERED";
      case "cancelled":
      case "returned":
        return "CANCELLED";
      default:
        return "PROCESSING";
    }
  }

  public static async createOrder(payload: SteadfastCreateOrderPayload): Promise<SteadfastCreateOrderResponse> {
    const response = await fetch(`${this.baseUrl}/create_order`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Steadfast API error: ${response.statusText} - ${errorText}`);
    }

    const data = await response.json();
    if (data.status !== 200 && data.status !== "success") {
      throw new Error(`Steadfast error: ${data.message || JSON.stringify(data)}`);
    }

    return data as SteadfastCreateOrderResponse;
  }

  public static async getStatusByCid(cid: string): Promise<SteadfastStatusResponse> {
    const response = await fetch(`${this.baseUrl}/status_by_cid/${cid}`, {
      method: "GET",
      headers: this.getHeaders(),
    });

    if (!response.ok) {
      throw new Error(`Steadfast API error: ${response.statusText}`);
    }

    return (await response.json()) as SteadfastStatusResponse;
  }

  public static async getTrackingByInvoice(invoice: string): Promise<unknown> {
    const response = await fetch(`${this.baseUrl}/trackings_by_invoice/${invoice}`, {
      method: "GET",
      headers: this.getHeaders(),
    });

    if (!response.ok) {
      throw new Error(`Steadfast API error: ${response.statusText}`);
    }

    return response.json();
  }
}
