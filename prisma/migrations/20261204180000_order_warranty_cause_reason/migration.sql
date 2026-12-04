-- HU-17: motivo de la clasificación de la causa de la falla en garantía.
ALTER TABLE "service_order" ADD COLUMN     "warrantyCauseReason" TEXT;
