#!/bin/bash
# NestaWallet Compliance Validation Script
# Automated compliance checking for HIPAA, SOC 2, HITRUST, and TEFCA

set -euo pipefail

# Configuration
NAMESPACE="nestawallet"
COMPLIANCE_REPORT_DIR="/tmp/compliance-reports"
TIMESTAMP=$(date +%Y%m%d-%H%M%S)

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Create report directory
mkdir -p ${COMPLIANCE_REPORT_DIR}

log() {
    echo -e "${GREEN}[$(date '+%Y-%m-%d %H:%M:%S')]${NC} $1"
}

warn() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# HIPAA Compliance Validation
validate_hipaa() {
    log "Starting HIPAA compliance validation..."
    
    local hipaa_report="${COMPLIANCE_REPORT_DIR}/hipaa-${TIMESTAMP}.json"
    local issues=0
    
    # Administrative Safeguards
    log "Checking HIPAA Administrative Safeguards..."
    
    # Security Officer Assignment
    kubectl get configmap security-policies -n ${NAMESPACE} >/dev/null 2>&1 || {
        error "Security policies not found"
        ((issues++))
    }
    
    # Workforce Training
    kubectl get configmap training-records -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "Training records not found"
        ((issues++))
    }
    
    # Information System Access Management
    kubectl get rolebindings -n ${NAMESPACE} | grep -q "least-privilege" || {
        warn "Least privilege access not enforced"
        ((issues++))
    }
    
    # Physical Safeguards
    log "Checking HIPAA Physical Safeguards..."
    
    # Facility Access Controls
    aws ec2 describe-security-groups --group-names "nestabox-db-access" >/dev/null 2>&1 || {
        error "Database security groups not properly configured"
        ((issues++))
    }
    
    # Workstation Security
    kubectl get networkpolicies -n ${NAMESPACE} | grep -q "workstation-isolation" || {
        warn "Workstation isolation policies not found"
        ((issues++))
    }
    
    # Technical Safeguards
    log "Checking HIPAA Technical Safeguards..."
    
    # Access Control
    kubectl get constraints must-have-encryption -n ${NAMESPACE} >/dev/null 2>&1 || {
        error "Encryption constraints not active"
        ((issues++))
    }
    
    # Audit Controls
    kubectl logs -l app=audit-logger -n ${NAMESPACE} --since=24h | grep -q "PHI_ACCESS" || {
        error "PHI access auditing not functioning"
        ((issues++))
    }
    
    # Integrity
    kubectl get networkpolicies phi-protection -n ${NAMESPACE} >/dev/null 2>&1 || {
        error "PHI protection network policies missing"
        ((issues++))
    }
    
    # Person or Entity Authentication
    kubectl get secret webauthn-config -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "Multi-factor authentication not fully configured"
        ((issues++))
    }
    
    # Transmission Security
    kubectl get secret nestabox-tls -n ${NAMESPACE} -o jsonpath='{.data.tls\.crt}' | base64 -d | openssl x509 -noout -text | grep -q "TLS" || {
        error "TLS certificates not properly configured"
        ((issues++))
    }
    
    # Generate HIPAA report
    cat > ${hipaa_report} << EOF
{
  "compliance_framework": "HIPAA",
  "validation_date": "$(date -Iseconds)",
  "total_checks": 12,
  "issues_found": ${issues},
  "compliance_status": "$([ ${issues} -eq 0 ] && echo "COMPLIANT" || echo "NON_COMPLIANT")",
  "safeguards": {
    "administrative": {
      "security_officer": "$(kubectl get configmap security-policies -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "FAIL")",
      "workforce_training": "$(kubectl get configmap training-records -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")",
      "access_management": "$(kubectl get rolebindings -n ${NAMESPACE} | grep -q "least-privilege" && echo "PASS" || echo "WARN")"
    },
    "physical": {
      "facility_access": "$(aws ec2 describe-security-groups --group-names "nestabox-db-access" >/dev/null 2>&1 && echo "PASS" || echo "FAIL")",
      "workstation_security": "$(kubectl get networkpolicies -n ${NAMESPACE} | grep -q "workstation-isolation" && echo "PASS" || echo "WARN")"
    },
    "technical": {
      "access_control": "$(kubectl get constraints must-have-encryption -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "FAIL")",
      "audit_controls": "$(kubectl logs -l app=audit-logger -n ${NAMESPACE} --since=24h | grep -q "PHI_ACCESS" && echo "PASS" || echo "FAIL")",
      "integrity": "$(kubectl get networkpolicies phi-protection -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "FAIL")",
      "authentication": "$(kubectl get secret webauthn-config -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")",
      "transmission_security": "$(kubectl get secret nestabox-tls -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "FAIL")"
    }
  },
  "recommendations": [
    "$([ ${issues} -gt 0 ] && echo "Address identified compliance gaps before production deployment")",
    "Schedule regular compliance assessments",
    "Implement continuous compliance monitoring",
    "Conduct staff training on HIPAA requirements"
  ]
}
EOF
    
    log "HIPAA validation completed. Issues found: ${issues}"
    return ${issues}
}

# SOC 2 Type II Validation
validate_soc2() {
    log "Starting SOC 2 Type II compliance validation..."
    
    local soc2_report="${COMPLIANCE_REPORT_DIR}/soc2-${TIMESTAMP}.json"
    local issues=0
    
    # Security Principle
    log "Checking SOC 2 Security controls..."
    
    # Access Controls
    kubectl auth can-i "*" "*" --as=system:anonymous && {
        error "Anonymous access allowed"
        ((issues++))
    } || log "Anonymous access properly restricted"
    
    # Logical and Physical Access Controls
    kubectl get psp restricted-psp >/dev/null 2>&1 || {
        error "Pod Security Policies not implemented"
        ((issues++))
    }
    
    # System Operations
    kubectl get deployment monitoring-stack -n monitoring >/dev/null 2>&1 || {
        warn "Monitoring stack not fully deployed"
        ((issues++))
    }
    
    # Change Management
    kubectl get configmap deployment-policies -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "Change management policies not documented"
        ((issues++))
    }
    
    # Risk Mitigation
    kubectl get networkpolicies default-deny -n ${NAMESPACE} >/dev/null 2>&1 || {
        error "Default deny network policies not implemented"
        ((issues++))
    }
    
    # Availability Principle
    log "Checking SOC 2 Availability controls..."
    
    # System Monitoring
    kubectl get servicemonitor nestabox-metrics -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "Application monitoring not configured"
        ((issues++))
    }
    
    # Backup and Recovery
    aws rds describe-db-cluster-snapshots --db-cluster-identifier nestabox-production-primary | grep -q "available" || {
        error "Database backups not available"
        ((issues++))
    }
    
    # Processing Integrity Principle
    log "Checking SOC 2 Processing Integrity controls..."
    
    # Data Validation
    kubectl get validatingwebhookconfiguration | grep -q "data-validation" || {
        warn "Data validation webhooks not configured"
        ((issues++))
    }
    
    # Error Handling
    kubectl logs -l app=nestabox-api -n ${NAMESPACE} --since=1h | grep -c "ERROR" | awk '{if($1>10) exit 1}' || {
        warn "High error rate detected"
        ((issues++))
    }
    
    # Confidentiality Principle
    log "Checking SOC 2 Confidentiality controls..."
    
    # Data Classification
    kubectl get configmap data-classification -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "Data classification policies not defined"
        ((issues++))
    }
    
    # Encryption
    aws kms describe-key --key-id alias/nestabox-encryption | grep -q "Enabled" || {
        error "Encryption keys not properly managed"
        ((issues++))
    }
    
    # Privacy Principle
    log "Checking SOC 2 Privacy controls..."
    
    # Consent Management
    kubectl get deployment consent-service -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "Consent management service not deployed"
        ((issues++))
    }
    
    # Data Retention
    kubectl get configmap retention-policies -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "Data retention policies not configured"
        ((issues++))
    }
    
    # Generate SOC 2 report
    cat > ${soc2_report} << EOF
{
  "compliance_framework": "SOC 2 Type II",
  "validation_date": "$(date -Iseconds)",
  "total_checks": 13,
  "issues_found": ${issues},
  "compliance_status": "$([ ${issues} -eq 0 ] && echo "COMPLIANT" || echo "NON_COMPLIANT")",
  "trust_services_criteria": {
    "security": {
      "access_controls": "$(kubectl auth can-i "*" "*" --as=system:anonymous >/dev/null 2>&1 && echo "FAIL" || echo "PASS")",
      "logical_physical_access": "$(kubectl get psp restricted-psp >/dev/null 2>&1 && echo "PASS" || echo "FAIL")",
      "system_operations": "$(kubectl get deployment monitoring-stack -n monitoring >/dev/null 2>&1 && echo "PASS" || echo "WARN")",
      "change_management": "$(kubectl get configmap deployment-policies -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")",
      "risk_mitigation": "$(kubectl get networkpolicies default-deny -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "FAIL")"
    },
    "availability": {
      "system_monitoring": "$(kubectl get servicemonitor nestabox-metrics -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")",
      "backup_recovery": "$(aws rds describe-db-cluster-snapshots --db-cluster-identifier nestabox-production-primary | grep -q "available" && echo "PASS" || echo "FAIL")"
    },
    "processing_integrity": {
      "data_validation": "$(kubectl get validatingwebhookconfiguration | grep -q "data-validation" && echo "PASS" || echo "WARN")",
      "error_handling": "CONDITIONAL"
    },
    "confidentiality": {
      "data_classification": "$(kubectl get configmap data-classification -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")",
      "encryption": "$(aws kms describe-key --key-id alias/nestabox-encryption | grep -q "Enabled" && echo "PASS" || echo "FAIL")"
    },
    "privacy": {
      "consent_management": "$(kubectl get deployment consent-service -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")",
      "data_retention": "$(kubectl get configmap retention-policies -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")"
    }
  }
}
EOF
    
    log "SOC 2 validation completed. Issues found: ${issues}"
    return ${issues}
}

# HITRUST CSF Validation
validate_hitrust() {
    log "Starting HITRUST CSF compliance validation..."
    
    local hitrust_report="${COMPLIANCE_REPORT_DIR}/hitrust-${TIMESTAMP}.json"
    local issues=0
    
    # Control Families Validation
    log "Checking HITRUST control families..."
    
    # Access Control (01)
    kubectl get rbac.authorization.k8s.io -A | grep -q "nestabox" || {
        error "Access control matrix not properly defined"
        ((issues++))
    }
    
    # Asset Management (02)
    kubectl get configmap asset-inventory -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "Asset inventory not maintained"
        ((issues++))
    }
    
    # Human Resources Security (03)
    kubectl get configmap hr-policies -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "HR security policies not documented"
        ((issues++))
    }
    
    # Physical Security (04)
    aws ec2 describe-instances --filters "Name=tag:Environment,Values=production" | grep -q "running" || {
        error "Production infrastructure not properly tagged"
        ((issues++))
    }
    
    # Communications & Operations Management (05)
    kubectl get deployment logging-system -n kube-system >/dev/null 2>&1 || {
        warn "Centralized logging not configured"
        ((issues++))
    }
    
    # Information Systems Acquisition (06)
    kubectl get configmap procurement-policies -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "System acquisition policies not defined"
        ((issues++))
    }
    
    # Incident Management (07)
    kubectl get deployment incident-response -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "Incident response system not deployed"
        ((issues++))
    }
    
    # Business Continuity Management (08)
    aws rds describe-db-clusters --query 'DBClusters[?contains(DBClusterIdentifier, `nestabox`)].MultiAZ' | grep -q "true" || {
        error "Multi-AZ database not configured"
        ((issues++))
    }
    
    # Compliance (09)
    kubectl get configmap compliance-policies -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "Compliance policies not documented"
        ((issues++))
    }
    
    # Generate HITRUST report
    cat > ${hitrust_report} << EOF
{
  "compliance_framework": "HITRUST CSF",
  "validation_date": "$(date -Iseconds)",
  "total_checks": 9,
  "issues_found": ${issues},
  "compliance_status": "$([ ${issues} -eq 0 ] && echo "COMPLIANT" || echo "NON_COMPLIANT")",
  "control_families": {
    "access_control": "$(kubectl get rbac.authorization.k8s.io -A | grep -q "nestabox" && echo "PASS" || echo "FAIL")",
    "asset_management": "$(kubectl get configmap asset-inventory -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")",
    "human_resources": "$(kubectl get configmap hr-policies -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")",
    "physical_security": "$(aws ec2 describe-instances --filters "Name=tag:Environment,Values=production" | grep -q "running" && echo "PASS" || echo "FAIL")",
    "operations_management": "$(kubectl get deployment logging-system -n kube-system >/dev/null 2>&1 && echo "PASS" || echo "WARN")",
    "systems_acquisition": "$(kubectl get configmap procurement-policies -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")",
    "incident_management": "$(kubectl get deployment incident-response -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")",
    "business_continuity": "$(aws rds describe-db-clusters --query 'DBClusters[?contains(DBClusterIdentifier, `nestabox`)].MultiAZ' | grep -q "true" && echo "PASS" || echo "FAIL")",
    "compliance": "$(kubectl get configmap compliance-policies -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")"
  }
}
EOF
    
    log "HITRUST validation completed. Issues found: ${issues}"
    return ${issues}
}

# TEFCA Readiness Validation
validate_tefca() {
    log "Starting TEFCA readiness validation..."
    
    local tefca_report="${COMPLIANCE_REPORT_DIR}/tefca-${TIMESTAMP}.json"
    local issues=0
    
    # Technical Framework
    log "Checking TEFCA technical requirements..."
    
    # FHIR R4+ Support
    kubectl get deployment fhir-server -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "FHIR server not deployed"
        ((issues++))
    }
    
    # HL7 Standards
    kubectl get configmap hl7-standards -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "HL7 standards configuration missing"
        ((issues++))
    }
    
    # Security Framework
    kubectl get secret oauth2-config -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "OAuth2 configuration for FHIR not found"
        ((issues++))
    }
    
    # Privacy Framework
    log "Checking TEFCA privacy requirements..."
    
    # Patient Consent
    kubectl get deployment consent-management -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "Consent management system not deployed"
        ((issues++))
    }
    
    # Minimum Necessary Standard
    kubectl get configmap data-minimization -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "Data minimization policies not configured"
        ((issues++))
    }
    
    # Governance Framework
    log "Checking TEFCA governance requirements..."
    
    # Data Use Agreements
    kubectl get configmap data-use-agreements -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "Data use agreements not documented"
        ((issues++))
    }
    
    # Participant Agreement
    kubectl get configmap participant-agreement -n ${NAMESPACE} >/dev/null 2>&1 || {
        warn "QHIN participant agreement not on file"
        ((issues++))
    }
    
    # Generate TEFCA report
    cat > ${tefca_report} << EOF
{
  "compliance_framework": "TEFCA",
  "validation_date": "$(date -Iseconds)",
  "total_checks": 7,
  "issues_found": ${issues},
  "readiness_status": "$([ ${issues} -eq 0 ] && echo "READY" || echo "NOT_READY")",
  "frameworks": {
    "technical": {
      "fhir_support": "$(kubectl get deployment fhir-server -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")",
      "hl7_standards": "$(kubectl get configmap hl7-standards -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")",
      "security_framework": "$(kubectl get secret oauth2-config -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")"
    },
    "privacy": {
      "patient_consent": "$(kubectl get deployment consent-management -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")",
      "minimum_necessary": "$(kubectl get configmap data-minimization -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")"
    },
    "governance": {
      "data_use_agreements": "$(kubectl get configmap data-use-agreements -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")",
      "participant_agreement": "$(kubectl get configmap participant-agreement -n ${NAMESPACE} >/dev/null 2>&1 && echo "PASS" || echo "WARN")"
    }
  }
}
EOF
    
    log "TEFCA validation completed. Issues found: ${issues}"
    return ${issues}
}

# Generate comprehensive compliance report
generate_summary_report() {
    local summary_report="${COMPLIANCE_REPORT_DIR}/compliance-summary-${TIMESTAMP}.json"
    
    log "Generating comprehensive compliance summary..."
    
    # Combine all reports
    cat > ${summary_report} << EOF
{
  "compliance_validation": {
    "timestamp": "$(date -Iseconds)",
    "environment": "production",
    "validator_version": "1.0.0",
    "frameworks": {
      "hipaa": $(cat ${COMPLIANCE_REPORT_DIR}/hipaa-${TIMESTAMP}.json 2>/dev/null || echo 'null'),
      "soc2": $(cat ${COMPLIANCE_REPORT_DIR}/soc2-${TIMESTAMP}.json 2>/dev/null || echo 'null'),
      "hitrust": $(cat ${COMPLIANCE_REPORT_DIR}/hitrust-${TIMESTAMP}.json 2>/dev/null || echo 'null'),
      "tefca": $(cat ${COMPLIANCE_REPORT_DIR}/tefca-${TIMESTAMP}.json 2>/dev/null || echo 'null')
    },
    "overall_status": "$([ $((hipaa_issues + soc2_issues + hitrust_issues + tefca_issues)) -eq 0 ] && echo "COMPLIANT" || echo "NON_COMPLIANT")",
    "total_issues": $((hipaa_issues + soc2_issues + hitrust_issues + tefca_issues)),
    "recommendations": [
      "Address all identified compliance gaps",
      "Implement continuous compliance monitoring",
      "Schedule regular compliance assessments",
      "Maintain up-to-date documentation",
      "Conduct staff training on compliance requirements"
    ],
    "next_assessment": "$(date -d '+90 days' -Iseconds)"
  }
}
EOF
    
    log "Compliance summary report generated: ${summary_report}"
}

# Main execution
main() {
    log "Starting comprehensive compliance validation for NestaWallet"
    
    # Validate each compliance framework
    validate_hipaa
    hipaa_issues=$?
    
    validate_soc2
    soc2_issues=$?
    
    validate_hitrust
    hitrust_issues=$?
    
    validate_tefca
    tefca_issues=$?
    
    # Generate summary
    generate_summary_report
    
    # Summary output
    local total_issues=$((hipaa_issues + soc2_issues + hitrust_issues + tefca_issues))
    
    log "Compliance validation completed"
    log "HIPAA issues: ${hipaa_issues}"
    log "SOC 2 issues: ${soc2_issues}"
    log "HITRUST issues: ${hitrust_issues}"
    log "TEFCA issues: ${tefca_issues}"
    log "Total issues: ${total_issues}"
    
    if [ ${total_issues} -eq 0 ]; then
        log "🎉 All compliance frameworks validated successfully!"
        log "NestaWallet is ready for production deployment"
    else
        warn "⚠️  Compliance issues found. Address before production deployment"
        log "Detailed reports available in: ${COMPLIANCE_REPORT_DIR}"
    fi
    
    # Upload reports to compliance storage
    if command -v aws >/dev/null 2>&1; then
        aws s3 cp ${COMPLIANCE_REPORT_DIR}/ s3://nestabox-compliance-reports/${TIMESTAMP}/ --recursive
        log "Compliance reports uploaded to S3"
    fi
    
    return ${total_issues}
}

# Execute main function if script is run directly
if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
    main "$@"
fi