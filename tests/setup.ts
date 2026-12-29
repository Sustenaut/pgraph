// quickpickle's setup: pubtest's shared steps (GRAMMAR.md) beside pgraph's own.
import { register } from "@sustenaut/pubtest";
import * as quickpickle from "quickpickle";

register(quickpickle, { runner: "quickpickle" });
