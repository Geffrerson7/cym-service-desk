import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  findCompanyNameByRuc,
  findOfficialName,
  findPersonNameByDni,
  isDecolectaConfigured,
  toNameCase,
} from "./decolecta";

const fetchMock = vi.fn();

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const RENIEC_OK = {
  first_name: "ROXANA KARINA",
  first_last_name: "DELGADO",
  second_last_name: "HUAMANI",
  full_name: "DELGADO HUAMANI ROXANA KARINA",
  document_number: "46027897",
};

const SUNAT_OK = {
  razon_social: "REXTIE  S.A.C.",
  numero_documento: "20601030013",
  estado: "ACTIVO",
  condicion: "HABIDO",
};

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("DECOLECTA_API_TOKEN", "token-de-prueba");
  vi.spyOn(console, "error").mockImplementation(() => {});
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("toNameCase", () => {
  it("pasa de mayúsculas a nombre propio, con partículas en minúscula", () => {
    expect(toNameCase("ROXANA KARINA  DELGADO HUAMANI")).toBe(
      "Roxana Karina Delgado Huamani",
    );
    expect(toNameCase("JOSÉ DE LA CRUZ ÑAHUI")).toBe("José de la Cruz Ñahui");
  });
});

describe("findPersonNameByDni (RENIEC)", () => {
  it("consulta con el token en la cabecera y arma nombres + apellidos", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, RENIEC_OK));
    await expect(findPersonNameByDni("46027897")).resolves.toBe(
      "Roxana Karina Delgado Huamani",
    );
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.decolecta.com/v1/reniec/dni?numero=46027897");
    expect(init.headers.Authorization).toBe("Bearer token-de-prueba");
  });

  it("descarta respuestas incompletas o de otro DNI", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { full_name: "X" }));
    await expect(findPersonNameByDni("46027897")).resolves.toBeNull();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { ...RENIEC_OK, document_number: "11111111" }),
    );
    await expect(findPersonNameByDni("46027897")).resolves.toBeNull();
  });
});

describe("findCompanyNameByRuc (SUNAT)", () => {
  it("devuelve la razón social tal como está registrada", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, SUNAT_OK));
    await expect(findCompanyNameByRuc("20601030013")).resolves.toBe(
      "REXTIE S.A.C.",
    );
    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe(
      "https://api.decolecta.com/v1/sunat/ruc?numero=20601030013",
    );
  });

  it("RUC no válido (422) u otro RUC en la respuesta: null", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(422, { message: "ruc no valido" }),
    );
    await expect(findCompanyNameByRuc("20601030013")).resolves.toBeNull();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { ...SUNAT_OK, numero_documento: "20100000000" }),
    );
    await expect(findCompanyNameByRuc("20601030013")).resolves.toBeNull();
  });
});

describe("findOfficialName", () => {
  it("elige RENIEC o SUNAT según el tipo de documento", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, SUNAT_OK));
    await findOfficialName("RUC", "20601030013");
    fetchMock.mockResolvedValueOnce(jsonResponse(200, RENIEC_OK));
    await findOfficialName("DNI", "46027897");
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "https://api.decolecta.com/v1/sunat/ruc?numero=20601030013",
      "https://api.decolecta.com/v1/reniec/dni?numero=46027897",
    ]);
  });

  it("sin token no consulta nada", async () => {
    vi.stubEnv("DECOLECTA_API_TOKEN", "");
    expect(isDecolectaConfigured()).toBe(false);
    await expect(findOfficialName("DNI", "46027897")).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("error del servicio o red caída: null (se escribe a mano)", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, {}));
    await expect(findOfficialName("DNI", "46027897")).resolves.toBeNull();
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(findOfficialName("RUC", "20601030013")).resolves.toBeNull();
  });
});
