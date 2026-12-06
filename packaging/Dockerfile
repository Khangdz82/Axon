# Minimal Axon v1.2.4 Native Compiler Container (Zero LLVM, Zero GCC)
FROM debian:bookworm-slim

LABEL org.opencontainers.image.title="Axon Programming Language"
LABEL org.opencontainers.image.description="Self-hosted multi-OS native systems language with Perceus 0-GC, capability security, and built-in MCP/LSP"
LABEL org.opencontainers.image.licenses="MIT"

ENV AXON_HOME=/opt/axon
ENV PATH="${AXON_HOME}/bin:${PATH}"

WORKDIR /opt/axon
COPY bin/axc-linux-x64 /opt/axon/bin/axc
COPY std /opt/axon/std
COPY AXON_LLM_SPEC.md axon_mcp.json LICENSE /opt/axon/

RUN chmod +x /opt/axon/bin/axc && useradd -m -u 10001 axonuser
USER axonuser
WORKDIR /workspace

ENTRYPOINT ["axc"]
CMD ["--help"]
