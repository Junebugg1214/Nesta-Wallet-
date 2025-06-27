# NestaWallet Production Infrastructure
# Multi-region, self-healing cloud stack with IaC

terraform {
  required_version = ">= 1.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.23"
    }
    helm = {
      source  = "hashicorp/helm"
      version = "~> 2.11"
    }
    datadog = {
      source  = "DataDog/datadog"
      version = "~> 3.33"
    }
  }

  backend "s3" {
    bucket         = "nestabox-terraform-state"
    key            = "production/terraform.tfstate"
    region         = "us-east-1"
    encrypt        = true
    dynamodb_table = "nestabox-terraform-locks"
  }
}

# Variables
variable "environment" {
  description = "Environment name"
  type        = string
  default     = "production"
}

variable "regions" {
  description = "AWS regions for multi-region deployment"
  type        = list(string)
  default     = ["us-east-1", "us-west-2", "eu-west-1"]
}

variable "compliance_features_enabled" {
  description = "Enable HIPAA/SOC2/HITRUST compliance features"
  type        = bool
  default     = true
}

# Data residency and region mapping
locals {
  region_data_residency = {
    "us-east-1" = "US"
    "us-west-2" = "US"
    "eu-west-1" = "EU"
    "ap-southeast-1" = "APAC"
  }
}

# Primary region setup
provider "aws" {
  region = var.regions[0]
  alias  = "primary"

  default_tags {
    tags = {
      Environment     = var.environment
      Project        = "NestaBox"
      Compliance     = "HIPAA-SOC2-HITRUST"
      DataResidency  = local.region_data_residency[var.regions[0]]
      IaC           = "terraform"
    }
  }
}

# Multi-region providers
provider "aws" {
  for_each = toset(slice(var.regions, 1, length(var.regions)))
  region   = each.value
  alias    = "region_${replace(each.value, "-", "_")}"

  default_tags {
    tags = {
      Environment     = var.environment
      Project        = "NestaBox"
      Compliance     = "HIPAA-SOC2-HITRUST"
      DataResidency  = local.region_data_residency[each.value]
      IaC           = "terraform"
    }
  }
}

# EKS Cluster with self-healing capabilities
module "eks_primary" {
  source = "./modules/eks"
  
  cluster_name    = "nestawallet-${var.environment}-primary"
  region          = var.regions[0]
  vpc_cidr        = "10.0.0.0/16"
  
  # Self-healing configuration
  enable_cluster_autoscaler = true
  enable_node_auto_recovery = true
  enable_pod_disruption_budgets = true
  
  # HIPAA compliance
  enable_envelope_encryption = var.compliance_features_enabled
  enable_private_endpoints   = var.compliance_features_enabled
  enable_audit_logging      = var.compliance_features_enabled
  
  node_groups = {
    application = {
      instance_types = ["m6i.large", "m6i.xlarge"]
      min_size      = 3
      max_size      = 20
      desired_size  = 6
      
      # Compliance requirements
      encrypt_ebs_volumes = true
      enable_imds_v2     = true
    }
    
    database = {
      instance_types = ["r6i.large", "r6i.xlarge"]
      min_size      = 2
      max_size      = 10
      desired_size  = 3
      
      # Database-specific settings
      taints = [{
        key    = "workload"
        value  = "database"
        effect = "NO_SCHEDULE"
      }]
    }
  }

  tags = {
    "kubernetes.io/cluster/nestabox-${var.environment}-primary" = "owned"
  }
}

# RDS Aurora PostgreSQL with multi-region replication
module "database_primary" {
  source = "./modules/rds"
  
  cluster_identifier = "nestawallet-${var.environment}-primary"
  engine            = "aurora-postgresql"
  engine_version    = "15.4"
  
  # HIPAA compliance
  storage_encrypted = true
  kms_key_id       = module.encryption.database_key_arn
  
  # High availability
  backup_retention_period = 30
  backup_window          = "03:00-04:00"
  maintenance_window     = "sun:04:00-sun:05:00"
  
  # Multi-region setup
  global_cluster_identifier = "nestawallet-${var.environment}-global"
  enable_global_write_forwarding = true
  
  # Performance and monitoring
  performance_insights_enabled = true
  monitoring_interval         = 60
  
  # Security
  vpc_security_group_ids = [module.security.database_sg_id]
  db_subnet_group_name   = module.networking.database_subnet_group_name
  
  # Automated backups and point-in-time recovery
  point_in_time_recovery_enabled = true
}

# CloudFront with WAF for global distribution
module "cdn" {
  source = "./modules/cloudfront"
  
  domain_name = "app.nestawallet.com"
  
  # Security headers for HIPAA compliance
  security_headers = {
    strict_transport_security = "max-age=63072000; includeSubDomains; preload"
    content_type_options     = "nosniff"
    frame_options           = "DENY"
    referrer_policy         = "strict-origin-when-cross-origin"
    permissions_policy      = "geolocation=(), microphone=(), camera=()"
  }
  
  # WAF rules
  waf_rules = [
    "AWSManagedRulesCommonRuleSet",
    "AWSManagedRulesOWASPTop10RuleSet",
    "AWSManagedRulesKnownBadInputsRuleSet",
    "AWSManagedRulesSQLiRuleSet"
  ]
  
  # Geo-restriction for compliance
  geo_restriction = {
    restriction_type = "whitelist"
    locations       = ["US", "CA", "GB", "DE", "FR", "AU"]
  }
}

# Encryption and key management
module "encryption" {
  source = "./modules/kms"
  
  # Region-based encryption keys
  keys = {
    database = {
      description = "NestaWallet database encryption key"
      policy      = data.aws_iam_policy_document.database_key_policy.json
    }
    
    application = {
      description = "NestaWallet application encryption key"
      policy      = data.aws_iam_policy_document.application_key_policy.json
    }
    
    backups = {
      description = "NestaWallet backup encryption key"
      policy      = data.aws_iam_policy_document.backup_key_policy.json
    }
  }
  
  # Cross-region key replication for disaster recovery
  enable_cross_region_replication = true
  replica_regions                = slice(var.regions, 1, length(var.regions))
}

# Observability and monitoring
module "observability" {
  source = "./modules/observability"
  
  cluster_name = module.eks_primary.cluster_name
  
  # Prometheus and Grafana
  enable_prometheus = true
  enable_grafana   = true
  enable_alertmanager = true
  
  # Log aggregation
  enable_fluentd = true
  enable_elasticsearch = true
  
  # APM and tracing
  enable_jaeger = true
  enable_datadog = true
  
  # SIEM for compliance
  enable_splunk_forwarding = var.compliance_features_enabled
  
  retention_days = 2555 # 7 years for HIPAA compliance
}

# Security and compliance
module "security" {
  source = "./modules/security"
  
  # Identity and access management
  enable_oidc_provider = true
  enable_service_accounts = true
  
  # Network security
  enable_network_policies = true
  enable_pod_security_policies = true
  
  # Image scanning
  enable_image_scanning = true
  enable_vulnerability_scanning = true
  
  # Secrets management
  enable_external_secrets = true
  secrets_backend = "aws-secrets-manager"
  
  # Compliance scanning
  enable_compliance_scanning = var.compliance_features_enabled
  compliance_frameworks = ["HIPAA", "SOC2", "HITRUST", "ISO27001"]
}

# Backup and disaster recovery
module "backup" {
  source = "./modules/backup"
  
  # Database backups
  enable_rds_backups = true
  backup_retention_days = 2555 # 7 years
  
  # Application data backups
  enable_persistent_volume_backups = true
  backup_schedule = "0 2 * * *" # Daily at 2 AM
  
  # Cross-region replication
  enable_cross_region_backups = true
  backup_regions = slice(var.regions, 1, length(var.regions))
  
  # Disaster recovery
  enable_automated_failover = true
  rpo_minutes = 15 # Recovery Point Objective
  rto_minutes = 60 # Recovery Time Objective
}

# Feature flags infrastructure
module "feature_flags" {
  source = "./modules/feature-flags"
  
  # LaunchDarkly or similar service
  enable_feature_flags = true
  
  # Environment-specific flags
  default_flags = {
    "fhir-r5-integration"     = false
    "webauthn-hardware-keys"  = false
    "verifiable-credentials"  = false
    "dynamic-consent"         = false
    "edge-ai-summaries"       = false
    "provider-copilot"        = false
    "api-marketplace"         = false
    "payer-dashboards"        = false
    "wellness-modules"        = false
    "data-licensing"          = false
  }
}

# API Gateway for microservices
module "api_gateway" {
  source = "./modules/api-gateway"
  
  # Rate limiting and throttling
  enable_rate_limiting = true
  requests_per_minute = 10000
  
  # Authentication
  enable_jwt_validation = true
  enable_api_key_auth = true
  
  # Monitoring
  enable_access_logging = true
  enable_execution_logging = true
  
  # CORS for web applications
  cors_configuration = {
    allow_credentials = true
    allow_headers    = ["authorization", "content-type", "x-api-key"]
    allow_methods    = ["GET", "POST", "PUT", "DELETE", "OPTIONS"]
    allow_origins    = ["https://app.nestabox.com"]
    max_age         = 300
  }
}

# Output important values
output "cluster_endpoint" {
  description = "EKS cluster endpoint"
  value       = module.eks_primary.cluster_endpoint
  sensitive   = true
}

output "database_endpoint" {
  description = "RDS cluster endpoint"
  value       = module.database_primary.cluster_endpoint
  sensitive   = true
}

output "cdn_domain_name" {
  description = "CloudFront distribution domain name"
  value       = module.cdn.domain_name
}

output "encryption_key_arns" {
  description = "KMS key ARNs for encryption"
  value       = module.encryption.key_arns
  sensitive   = true
}