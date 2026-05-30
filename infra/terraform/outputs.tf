# These feed the GitHub repo Variables/Secrets used by the deploy workflow.

output "alb_dns_name" {
  description = "Public URL of the backend (http://<this>/health)."
  value       = aws_lb.main.dns_name
}

output "ecr_repository_url" {
  description = "ECR_REPOSITORY value is the repo NAME below; this is the full URL."
  value       = aws_ecr_repository.backend.repository_url
}

output "ecr_repository_name" {
  description = "GitHub variable: ECR_REPOSITORY"
  value       = aws_ecr_repository.backend.name
}

output "ecs_cluster_name" {
  description = "GitHub variable: ECS_CLUSTER"
  value       = aws_ecs_cluster.main.name
}

output "ecs_service_name" {
  description = "GitHub variable: ECS_SERVICE"
  value       = aws_ecs_service.backend.name
}

output "task_family" {
  description = "GitHub variable: ECS_TASK_FAMILY"
  value       = aws_ecs_task_definition.backend.family
}

output "container_name" {
  description = "GitHub variable: CONTAINER_NAME"
  value       = local.container_name
}

output "github_actions_role_arn" {
  description = "GitHub variable: AWS_ROLE_ARN"
  value       = aws_iam_role.github_actions.arn
}

output "aws_region" {
  description = "GitHub variable: AWS_REGION"
  value       = var.aws_region
}

output "api_gateway_url" {
  description = "HTTPS invoke URL — set this as VITE_API_BASE_URL (or REACT_APP_API_BASE_URL) in Amplify."
  value       = aws_apigatewayv2_stage.default.invoke_url
}
