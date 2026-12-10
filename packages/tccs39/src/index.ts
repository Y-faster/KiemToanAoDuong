export { checkRigidPavement, type Dk3Verdict, type Model, type PavementResult, type RigidValues } from "./check.js";
export { limitState, type LimitState, type Verdict } from "./checks.js";
export { equivalentSubgrade, type EquivalentSubgrade, type Layer } from "./foundation.js";
export { concreteModulusFromTable, thermalExpansion, trafficClassOf, type TrafficClass } from "./materials.js";
export { fatigueFactor, flexuralRigidity, loadStress83, relativeStiffnessRadius } from "./model83.js";
export { baseLoadStress, interlayerStiffness, loadStress84, rBetaOf, twoLayerRadius, zetaOf } from "./model84.js";
export { sweepThickness, type SweepResult, type SweepRow } from "./sweep.js";
export {
  curlingFactor,
  curlingStressFactor,
  maxThermalStress,
  thermalFatigueFactor,
  type KtRegressionSet,
  type ThermalFatigue
} from "./thermal.js";
export {
  baseRequirementsSchema,
  coefficient,
  coefficientSchema,
  coefficientsSchema,
  concreteModulusSchema,
  dowelsSchema,
  laneDistributionSchema,
  lateralDistributionSchema,
  loadTccs39Data,
  parseTccs39Data,
  rawTccs39Data,
  reliabilitySchema,
  slabThicknessReferenceSchema,
  tccs39DataSchema,
  thermalExpansionSchema,
  tieBarsSchema,
  trafficClassesSchema,
  type Coefficient,
  type Tccs39Data
} from "./data.js";
export {
  aggregateSchema,
  baseSchema,
  baseTypeSchema,
  granularLayerSchema,
  pavementInputSchema,
  roadClassSchema,
  shoulderSchema,
  trafficClassSchema,
  type PavementInput
} from "./input.js";
export { computeNe } from "./stubs.js";
