; Axon v2.0.0 Locals / Scoping Queries
(function_declaration) @local.scope
(block) @local.scope
(for_statement) @local.scope

(parameter name: (identifier) @local.definition)
(let_statement name: (identifier) @local.definition)
(short_var_decl name: (identifier) @local.definition)
(identifier) @local.reference
