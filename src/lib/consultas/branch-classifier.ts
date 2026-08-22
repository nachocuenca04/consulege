import { getOpenAIChatClient, CLASSIFIER_MODEL } from "@/lib/openai/chat-client";
import { RAMAS_DERECHO, type ConsultaRama } from "@/db/schema";

const BRANCH_VALUES = [...RAMAS_DERECHO, "fuera_de_alcance"] as const;

const CLASSIFY_SCHEMA_NAME = "clasificar_rama";

const SYSTEM_PROMPT =
  "Sos un clasificador que determina la rama del derecho argentino aplicable a la descripción de un caso. " +
  "Ante la duda entre una rama soportada y fuera_de_alcance, elegí la rama soportada solo si el caso encuadra " +
  "con razonable claridad; de lo contrario, fuera_de_alcance.\n\n" +
  "Ramas:\n" +
  "civil_comercial: derecho civil y comercial general (contratos, propiedad, sucesiones, responsabilidad civil). " +
  "No incluye relaciones de familia ni relaciones de consumo: para esos casos usá las ramas específicas.\n" +
  "laboral: relaciones de trabajo en relación de dependencia (despidos, salarios, condiciones laborales).\n" +
  "derecho_consumidor: relaciones de consumo entre un consumidor o usuario y un proveedor de bienes o servicios " +
  "(compras, garantías, publicidad, productos o servicios defectuosos, prácticas abusivas).\n" +
  "derecho_familia: matrimonio, uniones convivenciales, divorcio, filiación, adopción, responsabilidad parental, " +
  "alimentos, régimen patrimonial del matrimonio.\n" +
  "fuera_de_alcance: cualquier caso que no encuadre claramente en las cuatro ramas anteriores (por ejemplo: derecho " +
  "penal, tributario, administrativo, migratorio, o una consulta que no es un caso legal).";

function isBranchValue(value: unknown): value is ConsultaRama {
  return typeof value === "string" && (BRANCH_VALUES as readonly string[]).includes(value);
}

/**
 * Classifies a case description into one of the 4 supported branches or
 * "fuera_de_alcance", via a single Structured Outputs call with a
 * strict, enum-constrained JSON schema — the model's output is
 * grammar-constrained to be one of the 4 valid values, not inferred from
 * free text or merely instructed.
 */
export async function classifyBranch(textoCaso: string): Promise<ConsultaRama> {
  const client = getOpenAIChatClient();

  const completion = await client.chat.completions.create({
    model: CLASSIFIER_MODEL,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: textoCaso },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: CLASSIFY_SCHEMA_NAME,
        strict: true,
        schema: {
          type: "object",
          properties: {
            rama_derecho: { type: "string", enum: [...BRANCH_VALUES] },
          },
          required: ["rama_derecho"],
          additionalProperties: false,
        },
      },
    },
  });

  const content = completion.choices[0]?.message.content;
  if (!content) {
    throw new Error("La clasificación de rama no devolvió un resultado válido.");
  }

  const parsed = JSON.parse(content) as { rama_derecho?: unknown };

  if (!isBranchValue(parsed.rama_derecho)) {
    throw new Error(`Rama de derecho inesperada: ${JSON.stringify(parsed.rama_derecho)}`);
  }

  return parsed.rama_derecho;
}
