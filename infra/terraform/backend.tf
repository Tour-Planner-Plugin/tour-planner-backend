# Remote state (recommended for a team).
#
# Defaults to LOCAL state so the first `terraform apply` works with zero setup.
# To switch to S3 remote state:
#   1. Create the bucket once (and optional DynamoDB lock table):
#        aws s3api create-bucket --bucket <your-tf-state-bucket> \
#          --region ap-southeast-2 \
#          --create-bucket-configuration LocationConstraint=ap-southeast-2
#        aws s3api put-bucket-versioning --bucket <your-tf-state-bucket> \
#          --versioning-configuration Status=Enabled
#   2. Uncomment the block below, fill in the bucket name, and run `terraform init -migrate-state`.

terraform {
  backend "s3" {
    bucket       = "terraform-state-bucket-v1.0"
    key          = "tour-planner-backend/terraform.tfstate"
    region       = "ap-southeast-2"
    encrypt      = true
    use_lockfile = true
  }
}
