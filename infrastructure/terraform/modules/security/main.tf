# Security module for HIPAA, SOC 2, HITRUST compliance

# Pod Security Standards
resource "kubernetes_pod_security_policy" "restricted" {
  metadata {
    name = "nestabox-restricted"
    annotations = {
      "seccomp.security.alpha.kubernetes.io/allowedProfileNames" = "runtime/default"
      "seccomp.security.alpha.kubernetes.io/defaultProfileName"  = "runtime/default"
      "apparmor.security.beta.kubernetes.io/allowedProfileNames" = "runtime/default"
      "apparmor.security.beta.kubernetes.io/defaultProfileName"  = "runtime/default"
    }
  }

  spec {
    privileged                = false
    allow_privilege_escalation = false
    required_drop_capabilities = ["ALL"]
    allowed_capabilities      = []
    volumes = [
      "configMap",
      "emptyDir",
      "projected",
      "secret",
      "downwardAPI",
      "persistentVolumeClaim"
    ]

    run_as_user {
      rule = "MustRunAsNonRoot"
    }

    run_as_group {
      rule = "MustRunAs"
      range {
        min = 1
        max = 65535
      }
    }

    se_linux {
      rule = "RunAsAny"
    }

    fs_group {
      rule = "RunAsAny"
    }

    read_only_root_filesystem = true
  }
}

# Network Policies for microsegmentation
resource "kubernetes_network_policy" "default_deny" {
  metadata {
    name      = "default-deny-all"
    namespace = "nestabox"
  }

  spec {
    pod_selector {}
    policy_types = ["Ingress", "Egress"]
  }
}

resource "kubernetes_network_policy" "allow_application" {
  metadata {
    name      = "allow-application-traffic"
    namespace = "nestabox"
  }

  spec {
    pod_selector {
      match_labels = {
        app = "nestabox-api"
      }
    }

    policy_types = ["Ingress", "Egress"]

    ingress {
      from {
        pod_selector {
          match_labels = {
            app = "nestabox-frontend"
          }
        }
      }
      ports {
        protocol = "TCP"
        port     = "5000"
      }
    }

    egress {
      to {
        pod_selector {
          match_labels = {
            app = "postgresql"
          }
        }
      }
      ports {
        protocol = "TCP"
        port     = "5432"
      }
    }
  }
}

# Security Context Constraints
resource "kubernetes_manifest" "security_context_constraint" {
  manifest = {
    apiVersion = "security.openshift.io/v1"
    kind       = "SecurityContextConstraints"
    metadata = {
      name = "nestabox-scc"
      annotations = {
        "kubernetes.io/description" = "NestaBox security context constraints for HIPAA compliance"
      }
    }
    spec = {
      allowHostDirVolumePlugin = false
      allowHostIPC            = false
      allowHostNetwork        = false
      allowHostPID            = false
      allowHostPorts          = false
      allowPrivilegedContainer = false
      allowedCapabilities     = []
      defaultAddCapabilities  = []
      requiredDropCapabilities = ["ALL"]
      readOnlyRootFilesystem  = true
      runAsUser = {
        type = "MustRunAsNonRoot"
      }
      seLinuxContext = {
        type = "RunAsAny"
      }
      volumes = [
        "configMap",
        "downwardAPI",
        "emptyDir",
        "persistentVolumeClaim",
        "projected",
        "secret"
      ]
    }
  }
}

# OPA Gatekeeper for policy enforcement
resource "helm_release" "gatekeeper" {
  name       = "gatekeeper"
  repository = "https://open-policy-agent.github.io/gatekeeper/charts"
  chart      = "gatekeeper"
  namespace  = "gatekeeper-system"
  create_namespace = true

  values = [
    yamlencode({
      replicas = 3
      
      # Resource requirements for production
      resources = {
        limits = {
          cpu    = "1000m"
          memory = "512Mi"
        }
        requests = {
          cpu    = "100m"
          memory = "256Mi"
        }
      }
      
      # Audit configuration
      audit = {
        replicas = 2
        resources = {
          limits = {
            cpu    = "1000m"
            memory = "512Mi"
          }
          requests = {
            cpu    = "100m"
            memory = "256Mi"
          }
        }
      }
      
      # Mutation webhook
      mutations = {
        enable = true
      }
      
      # Compliance policies
      constraintViolationsLimit = 20
      auditInterval = 60
    })
  ]
}

# Falco for runtime security monitoring
resource "helm_release" "falco" {
  name       = "falco"
  repository = "https://falcosecurity.github.io/charts"
  chart      = "falco"
  namespace  = "falco"
  create_namespace = true

  values = [
    yamlencode({
      # HIPAA compliance settings
      syscall_event_drops = {
        actions = ["log", "alert"]
        rate = 0.03333
        max_burst = 10
      }
      
      # Custom rules for healthcare compliance
      customRules = {
        "hipaa_violations.yaml" = <<-EOF
          - rule: Unauthorized PHI Access
            desc: Detect unauthorized access to protected health information
            condition: >
              open_read and
              (fd.filename contains "/var/lib/postgresql" or
               fd.filename contains "/opt/nestabox/uploads") and
              not proc.name in (postgres, node, nginx)
            output: >
              Unauthorized PHI access detected (user=%user.name command=%proc.cmdline
              file=%fd.name container=%container.name)
            priority: CRITICAL
            tags: [hipaa, phi, unauthorized_access]
          
          - rule: Suspicious Medical Record Access
            desc: Detect suspicious patterns in medical record access
            condition: >
              (proc.name = "node" or proc.name = "postgres") and
              evt.type = open and
              fd.filename contains "medical_records" and
              evt.rawtime.s - container.start_ts.s < 60
            output: >
              Suspicious medical record access shortly after container start
              (user=%user.name command=%proc.cmdline file=%fd.name)
            priority: WARNING
            tags: [hipaa, medical_records, suspicious_access]
        EOF
      }
      
      # Integrations
      integrations = {
        gcscc = {
          enabled = false
        }
        natsOutput = {
          enabled = false
        }
        snsOutput = {
          enabled = true
          topic = "arn:aws:sns:us-east-1:ACCOUNT:nestabox-security-alerts"
        }
        pubsubOutput = {
          enabled = false
        }
      }
      
      # Resource limits
      resources = {
        limits = {
          cpu = "200m"
          memory = "512Mi"
        }
        requests = {
          cpu = "100m"
          memory = "512Mi"
        }
      }
    })
  ]
}

# Twistlock/Prisma Cloud for container security
resource "kubernetes_manifest" "twistlock_console" {
  count = var.enable_twistlock ? 1 : 0
  
  manifest = {
    apiVersion = "apps/v1"
    kind       = "Deployment"
    metadata = {
      name      = "twistlock-console"
      namespace = "twistlock"
    }
    spec = {
      replicas = 1
      selector = {
        matchLabels = {
          app = "twistlock-console"
        }
      }
      template = {
        metadata = {
          labels = {
            app = "twistlock-console"
          }
        }
        spec = {
          containers = [{
            name  = "twistlock-console"
            image = "registry.twistlock.com/twistlock/console:console_30_03_123"
            
            # Security context
            securityContext = {
              runAsNonRoot = true
              runAsUser    = 2674
              readOnlyRootFilesystem = true
            }
            
            # Environment variables
            env = [
              {
                name = "DEFENDER_LISTENER_TYPE"
                value = "none"
              },
              {
                name = "HIGH_AVAILABILITY_ENABLED"
                value = "false"
              }
            ]
            
            # Resource limits
            resources = {
              limits = {
                cpu    = "2"
                memory = "4Gi"
              }
              requests = {
                cpu    = "1"
                memory = "2Gi"
              }
            }
            
            # Persistent storage
            volumeMounts = [{
              name      = "twistlock-config-volume"
              mountPath = "/var/lib/twistlock"
            }]
          }]
          
          volumes = [{
            name = "twistlock-config-volume"
            persistentVolumeClaim = {
              claimName = "twistlock-console"
            }
          }]
        }
      }
    }
  }
}

# External Secrets Operator for secrets management
resource "helm_release" "external_secrets" {
  name       = "external-secrets"
  repository = "https://charts.external-secrets.io"
  chart      = "external-secrets"
  namespace  = "external-secrets"
  create_namespace = true

  values = [
    yamlencode({
      installCRDs = true
      
      replicaCount = 2
      
      # Webhook configuration for high availability
      webhook = {
        replicaCount = 2
      }
      
      certController = {
        replicaCount = 2
      }
      
      # Resource requirements
      resources = {
        limits = {
          cpu    = "200m"
          memory = "256Mi"
        }
        requests = {
          cpu    = "100m"
          memory = "128Mi"
        }
      }
      
      # Security context
      securityContext = {
        runAsNonRoot = true
        runAsUser    = 65534
      }
      
      # Pod security context
      podSecurityContext = {
        fsGroup = 65534
      }
    })
  ]
}

# AWS Secrets Manager SecretStore
resource "kubernetes_manifest" "aws_secret_store" {
  manifest = {
    apiVersion = "external-secrets.io/v1beta1"
    kind       = "SecretStore"
    metadata = {
      name      = "aws-secrets-manager"
      namespace = "nestabox"
    }
    spec = {
      provider = {
        aws = {
          service = "SecretsManager"
          region  = var.aws_region
          auth = {
            secretRef = {
              accessKeyID = {
                name = "aws-secret"
                key  = "access-key-id"
              }
              secretAccessKey = {
                name = "aws-secret"
                key  = "secret-access-key"
              }
            }
          }
        }
      }
    }
  }
}

# Variables
variable "aws_region" {
  description = "AWS region"
  type        = string
  default     = "us-east-1"
}

variable "enable_twistlock" {
  description = "Enable Twistlock container security"
  type        = bool
  default     = true
}

variable "enable_compliance_scanning" {
  description = "Enable compliance scanning tools"
  type        = bool
  default     = true
}

# Outputs
output "security_group_ids" {
  description = "Security group IDs for application access"
  value = {
    application = aws_security_group.application.id
    database   = aws_security_group.database.id
  }
}

output "iam_role_arns" {
  description = "IAM role ARNs for service accounts"
  value = {
    external_secrets = aws_iam_role.external_secrets.arn
    pod_identity    = aws_iam_role.pod_identity.arn
  }
}