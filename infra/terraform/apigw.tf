# HTTP API Gateway — HTTPS proxy in front of the HTTP-only ALB.
# Solves mixed-content errors when the frontend is served over HTTPS (e.g. Amplify)
# but the ALB has no ACM cert / custom domain yet.
#
# Route: ANY /{proxy+} → http://ALB/{proxy}
# The $default stage gives a clean invoke URL with no stage prefix.

resource "aws_apigatewayv2_api" "backend" {
  name          = "${var.project_name}-api"
  protocol_type = "HTTP"
}

resource "aws_apigatewayv2_integration" "alb" {
  api_id             = aws_apigatewayv2_api.backend.id
  integration_type   = "HTTP_PROXY"
  integration_uri    = "http://${aws_lb.main.dns_name}/{proxy}"
  integration_method = "ANY"
}

resource "aws_apigatewayv2_route" "catch_all" {
  api_id    = aws_apigatewayv2_api.backend.id
  route_key = "ANY /{proxy+}"
  target    = "integrations/${aws_apigatewayv2_integration.alb.id}"
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.backend.id
  name        = "$default"
  auto_deploy = true
}
