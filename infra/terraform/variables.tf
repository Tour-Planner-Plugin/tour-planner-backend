variable "aws_region" {
  description = "AWS region to deploy into. Defaults to the Supabase project's region."
  type        = string
  default     = "ap-southeast-2"
}

variable "project_name" {
  description = "Name prefix applied to all resources."
  type        = string
  default     = "tour-planner"
}

variable "github_org" {
  description = "GitHub organisation (or personal account) whose Actions workflows may assume the deploy role."
  type        = string
}

variable "github_repos" {
  description = <<-EOT
    Optional list of repository names (without owner prefix) to restrict the OIDC trust to specific
    repos within the org. Leave empty to allow ALL repos in the org.
    e.g. ["tour-planner-backend", "tour-planner-frontend"]
  EOT
  type        = list(string)
  default     = []
}

variable "instance_type" {
  description = "EC2 instance type for the ECS container host."
  type        = string
  default     = "t3.small"
}

variable "container_port" {
  description = "Port the NestJS app listens on inside the container."
  type        = number
  default     = 3000
}

variable "desired_count" {
  description = "Number of running tasks for the backend service."
  type        = number
  default     = 1
}

variable "vpc_cidr" {
  description = "CIDR block for the VPC."
  type        = string
  default     = "10.20.0.0/16"
}

# -----------------------------------------------------------------------------
# Secrets — stored as SSM SecureString parameters at apply time.
# Set these in terraform.tfvars (which is gitignored) — never commit them.
# -----------------------------------------------------------------------------
variable "database_url" {
  description = "Supabase session-pooler URL used by Prisma Client at runtime."
  type        = string
  sensitive   = true
}

variable "direct_url" {
  description = "Supabase direct URL used by Prisma Migrate (not via pooler)."
  type        = string
  sensitive   = true
}

variable "google_maps_api_key" {
  description = "Google Maps API key (Distance Matrix, Geocoding, Places)."
  type        = string
  sensitive   = true
}

variable "pickme_rides_handoff_url" {
  description = "URL of the PickMe scheduled-rides handoff endpoint."
  type        = string
  sensitive   = true
}
