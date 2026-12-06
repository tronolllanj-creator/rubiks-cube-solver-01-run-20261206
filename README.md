# Rubik's Cube Solver

Kociemba two-phase solver written from scratch in TypeScript (Node 22, standard library only). One run solves all 10 cubes in `/input`, writing one move string per cube to `/output/<id>/solution.txt`. Deterministic: search budgets are node counts, never the wall clock.

Phase 1 reaches G1 (oriented corners/edges, E-slice edges in the E-slice) with IDA* over twist/flip/slice coordinates and combined pruning tables; phase 2 solves inside G1 over corner/edge permutations. The cube, its inverse, and both move orders are tried and the shortest solution kept.
