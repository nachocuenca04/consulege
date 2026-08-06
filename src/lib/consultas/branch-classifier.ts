import type Anthropic from "@anthropic-ai/sdk";
import { getAnthropicClient, CLASSIFIER_MODEL } from "@/lib/anthropic/client";
import { RAMAS_DERECHO, type ConsultaRama } from "@/db/schema";

const BRANCH_VALUES = [...RAMAS_DERECHO, "fuera_de_alcance"] as const;

const CLASSIFY_TOOL_NAME = "clasificar_rama";

const CLASSIFY_TOOL: Anthropic.Tool = {
  name: CLASSIFY_TOOL_NAME,
  description:
    "Clasifica la rama del derecho argentino aplicable a la descripción de un caso legal.",
  input_schema: {
    type: "object",
    properties: {
      rama_derecho: {
        type: "string",
        enum: [...BRANCH_VALUES],
        description:
          "civil_comercial: derecho civil y comercial (contratos, propiedad, familia, sucesiones, responsabilidad civil, consumidor). " +
          "laboral: relaciones de trabajo en relación de dependencia (despidos, salarios, condiciones laborales). " +
          "penal: delitos y proceso penal. " +
          "fuera_de_alcance: cualquier caso que no encuadre claramente en las tres ramas anteriores (por ejemplo: derecho tributario, administrativo, migratorio, de familia internacional, o una consulta que no es un caso legal).",
      },
    },
    required: ["rama_derecho"],
  },
};

const SYSTEM_PROMPT =
  "Sos un clasificador que determina la rama del derecho argentino aplicable a la descripción de un caso. " +
  "Usá siempre la herramienta provista para responder. Ante la duda entre una rama soportada y fuera_de_alcance, " +
  "elegí la rama soportada solo si el caso encuadra con razonable claridad; de lo contrario, fuera_de_alcance.";

function isBranchValue(value: unknown): value is ConsultaRama {
  return typeof value === "string" && (BRANCH_VALUES as readonly string[]).includes(value);
}

/**
 * Classifies a case description into one of the 3 supported branches or
 * "fuera_de_alcance", via a single forced tool-use call with an
 * enum-constrained input schema — the model's output is structurally
 * guaranteed to be one of the 4 valid values, not inferred from free text.
 */
export async function classifyBranch(textoCaso: string): Promise<ConsultaRama> {
  const client = getAnthropicClient();

  const message = await client.messages.create({
    model: CLASSIFIER_MODEL,
    max_tokens: 256,
    system: SYSTEM_PROMPT,
    tools: [CLASSIFY_TOOL],
    tool_choice: { type: "tool", name: CLASSIFY_TOOL_NAME },
    messages: [{ role: "user", content: textoCaso }],
  });

  const toolUse = message.content.find(
    (block): block is Anthropic.ToolUseBlock => block.type === "tool_use",
  );

  if (!toolUse || toolUse.name !== CLASSIFY_TOOL_NAME) {
    throw new Error("La clasificación de rama no devolvió un resultado válido.");
  }

  const input = toolUse.input as { rama_derecho?: unknown };

  if (!isBranchValue(input.rama_derecho)) {
    throw new Error(`Rama de derecho inesperada: ${JSON.stringify(input.rama_derecho)}`);
  }

  return input.rama_derecho;
}
