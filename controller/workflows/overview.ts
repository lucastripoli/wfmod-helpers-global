import { defineWorkflow } from "../../../src/types";

function asObject(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export default defineWorkflow({
  id: "helpers_global.overview",
  description: "Catalogo de funcoes helper por modulo, com o codigo de cada uma",
  initial: "start",
  final: "done",
  failedState: "failed",
  errorTransition: "fail",
  transitions: [
    { name: "collect", from: "start", to: "collected" },
    { name: "render", from: "collected", to: "done" },
    { name: "fail", from: "*", to: "failed" },
  ],
  steps: {
    async collect(context) {
      const registry = context.registry;
      if (!registry) throw new Error("context.registry indisponivel (core desatualizado?)");

      const byModule = new Map<string, typeof registry.helpers>();
      for (const helper of registry.helpers) {
        const list = byModule.get(helper.moduleId) ?? [];
        list.push(helper);
        byModule.set(helper.moduleId, list);
      }

      let functionTotal = 0;
      const modules = [...byModule.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([moduleId, helperModules]) => ({
          id: moduleId,
          helpers: helperModules
            .slice()
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((helper) => {
              functionTotal += helper.functions.length;
              const total = helper.functions.length;
              return {
                qualified: `${helper.namespace}.${helper.name}`,
                usage: `context.helpers.${helper.namespace}.${helper.name}`,
                function_count: total,
                has_functions: total > 0,
                function_names: helper.functions.map((fn) => fn.name).join(", "),
                slides: helper.functions.map((fn, index) => ({
                  fn_name: fn.name,
                  code: fn.code,
                  position: `${index + 1}/${total}`,
                })),
              };
            }),
        }));

      context.state.view = {
        modules,
        module_count: modules.length,
        function_total: functionTotal,
      };
    },

    async render(context) {
      const config = asObject(context.env.helpersGlobal);
      const templateWizardUrl =
        String(config.templateWizardUrl ?? "") || process.env.TEMPLATEWIZARD_URL || "http://127.0.0.1:8080";
      const templateRoute = String(config.template ?? "/helpers-global/overview");

      const response = await fetch(`${templateWizardUrl}/render`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ route: templateRoute, data: context.state.view }),
      });
      if (!response.ok) {
        throw new Error(`TemplateWizard /render (helpers-global) falhou: HTTP ${response.status} (${await response.text()})`);
      }
      context.output.html = await response.text();
    },
  },
});
