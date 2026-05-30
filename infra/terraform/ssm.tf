# SecureString parameters injected into the container at runtime.
#
# Values come from terraform.tfvars (gitignored) and are stored encrypted
# in Terraform state (S3 backend with encrypt = true).
# To rotate a secret: update terraform.tfvars and re-run terraform apply.

locals {
  secret_names = [
    "DATABASE_URL",
    "DIRECT_URL",
    "GOOGLE_MAPS_API_KEY",
    "PICKME_RIDES_HANDOFF_URL",
  ]

  secret_values = {
    DATABASE_URL             = var.database_url
    DIRECT_URL               = var.direct_url
    GOOGLE_MAPS_API_KEY      = var.google_maps_api_key
    PICKME_RIDES_HANDOFF_URL = var.pickme_rides_handoff_url
  }
}

resource "aws_ssm_parameter" "secrets" {
  for_each = toset(local.secret_names)

  name  = "/${var.project_name}/prod/${each.value}"
  type  = "SecureString"
  value = local.secret_values[each.value]
}
