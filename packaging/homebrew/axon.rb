# Template formula — release SHA-256 digests are injected automatically by `.github/workflows/release.yml`
# into `release_assets/axon.rb` when publishing a tagged release.
class Axon < Formula
  desc "Self-hosted Pythonic native systems language with Perceus 0-GC, capability security, LSP & MCP"
  homepage "https://github.com/Khangdz82/Axon"
  version "1.2.3"
  license "MIT"

  on_macos do
    on_arm do
      url "https://github.com/Khangdz82/Axon/releases/download/v1.2.3/axon-v1.2.3-macos-arm64.tar.gz"
      sha256 "REPLACE_WITH_RELEASE_SHA256_MACOS_ARM64"
    end
  end

  on_linux do
    on_intel do
      url "https://github.com/Khangdz82/Axon/releases/download/v1.2.3/axon-v1.2.3-linux-x64.tar.gz"
      sha256 "REPLACE_WITH_RELEASE_SHA256_LINUX_X64"
    end
  end

  def install
    libexec.install "bin/axc", "std"
    libexec.install "AXON_LLM_SPEC.md" if File.exist?("AXON_LLM_SPEC.md")
    libexec.install "axon_mcp.json" if File.exist?("axon_mcp.json")
    bin.install_symlink libexec/"axc"
  end

  test do
    assert_match "axc 1.2.3", shell_output("#{bin}/axc version")
  end
end
