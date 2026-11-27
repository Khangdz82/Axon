{
  description = "Axon v2.0.0 — Self-hosted multi-OS native systems language with Perceus 0-GC, capability security, LSP & MCP";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  };

  outputs = { self, nixpkgs }:
    let
      supportedSystems = [ "x86_64-linux" "aarch64-darwin" ];
      forAllSystems = nixpkgs.lib.genAttrs supportedSystems;
    in {
      packages = forAllSystems (system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
          binSrc = if system == "x86_64-linux" then ./bin/axc-linux-x64 else ./bin/axc-macos-arm64;
        in {
          default = pkgs.stdenvNoCC.mkDerivation {
            pname = "axon";
            version = "2.0.0";
            src = ./.;
            installPhase = ''
              mkdir -p $out/bin $out/std
              cp ${binSrc} $out/bin/axc
              chmod +x $out/bin/axc
              cp -r std/*.ax $out/std/
              [ -f AXON_LLM_SPEC.md ] && cp AXON_LLM_SPEC.md $out/ || true
              [ -f axon_mcp.json ] && cp axon_mcp.json $out/ || true
            '';
          };
        });
    };
}
