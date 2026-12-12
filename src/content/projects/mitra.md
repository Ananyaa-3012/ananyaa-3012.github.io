---
title: "MITRA: Multi-agent Intelligent Text Retrieval and Analysis"
summary: Local, private multi-agent RAG system for physics research documents
tech: ["Python", "LangGraph", "LanceDB", "SQLite", "FastAPI", "PyTorch", "Next.js", "Gemma-3", "nomic-embed-text", "BGE Reranker"]
order: 1
---

- Built an ingestion pipeline that converts HTML and LaTeX documents to Markdown, splits them into parent sections and child chunks with LLM-generated keywords, and stores embeddings in LanceDB with metadata in SQLite.
- Designed a LangGraph multi-agent graph (router, retriever, reranker, grader, synthesizer) that answers questions with numbered citations, with separate modes for physics analysis papers and shift documentation.
- Ran the LLM as a persistent FastAPI GPU model server, so the agent backend could hot-reload without reloading the 4-bit quantized model from VRAM.
