# NestaWallet - HIPAA Compliant Medical Records Platform

## Overview

NestaWallet is a secure, HIPAA-compliant medical records management platform that allows patients to upload, organize, and share their health documents with AI-powered analysis capabilities. The application provides a patient portal for managing medical records and a provider portal for accessing shared records through secure access codes.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Build Tool**: Vite for fast development and optimized builds
- **UI Library**: Radix UI components with Tailwind CSS for styling
- **State Management**: TanStack Query (React Query) for server state management
- **Routing**: Wouter for lightweight client-side routing
- **Styling**: Tailwind CSS with shadcn/ui component system

### Backend Architecture
- **Runtime**: Node.js with Express.js server
- **Language**: TypeScript with ES modules
- **Database**: PostgreSQL with Neon serverless driver
- **ORM**: Drizzle ORM for type-safe database operations
- **Authentication**: Replit Auth with OpenID Connect integration
- **Session Management**: Express sessions with PostgreSQL store
- **File Handling**: Multer for file uploads with local storage

### Database Schema
- **Users**: Stores user authentication data and profiles (required for Replit Auth)
- **Sessions**: Session storage table (required for Replit Auth)
- **Medical Records**: Stores file metadata, AI analysis results, and categorization
- **Record Shares**: Manages secure sharing with access codes and expiration
- **Chat Messages**: Stores AI assistant conversation history
- **Audit Logs**: Tracks all user actions for compliance
- **Wearable Connections**: Manages connected devices and OAuth tokens
- **Wearable Data**: Stores real-time health metrics from connected devices
- **Digital Twin Metrics**: Health scores, predictions, and insights

## Key Components

### Authentication System
- Integrates with Replit's OpenID Connect authentication
- Manages user sessions with PostgreSQL-backed session store
- Supports role-based access (patient/provider)
- Implements proper logout and session management

### File Upload and Storage
- Supports PDF, JPG, and PNG medical documents up to 10MB
- Uses local file system storage in `/uploads` directory
- Validates file types and sizes for security
- Generates unique file names to prevent conflicts

### AI Integration
- Uses OpenAI GPT-4o for medical document analysis
- Supports both image and PDF document processing
- Enhanced AI assistant with intelligent data querying capabilities
- Supports specific medical data queries (medications, lab results, diagnoses)
- Provider-focused AI analysis tools for comprehensive patient data review
- Maintains conversation history for continuity
- Digital twin AI modeling for predictive health insights

### EHR/EMR Integration System
- SMART on FHIR R4 compliant integration with major EHR systems
- OAuth 2.0 authentication flow for secure healthcare data access
- Real-time synchronization of medical records from Epic, Cerner, Allscripts, athenahealth
- FHIR resource processing (Observations, DiagnosticReports, Conditions, MedicationRequests)
- Encrypted token storage with automatic refresh token management
- Incremental sync capabilities with comprehensive error handling and retry logic
- Connection management interface with sync history and monitoring

### Digital Twin Technology
- AI-powered virtual health model using patient's complete medical history
- Real-time health score calculation and trend analysis
- Predictive risk assessment for potential health conditions
- Personalized health insights and recommendations
- Integration with EHR data for comprehensive health modeling
- Interactive dashboard with multiple analysis views
- Automatic updates from wearable device data for continuous health monitoring

### Wearable Device Integration
- Support for major wearable platforms (Fitbit, Apple Health, Garmin, Samsung Health, Google Fit, Polar, Withings, Oura, WHOOP)
- OAuth 2.0 authentication flows for secure device data access
- Real-time synchronization of health metrics (steps, heart rate, sleep, weight, blood pressure, etc.)
- Configurable data type selection and sync frequency per device
- Encrypted token storage with automatic refresh capabilities
- Comprehensive device management with connection monitoring and sync logs
- Automatic digital twin updates with wearable data for enhanced health modeling

### Secure Sharing System
- Generates random 6-character access codes for record sharing
- Supports expiration dates and access tracking
- Allows providers to access records with credentials verification
- Implements audit logging for all access attempts

### Provider Portal
- Allows healthcare providers to access shared records
- Requires license number and facility information
- Tracks access attempts and maintains audit trail
- Provides comprehensive view of patient records

## Data Flow

1. **User Authentication**: Users authenticate through Replit Auth, creating sessions stored in PostgreSQL
2. **Document Upload**: Users upload medical documents through drag-and-drop interface
3. **AI Analysis**: Uploaded documents are analyzed by OpenAI for content extraction and insights
4. **Record Management**: Users can categorize, search, and organize their medical records
5. **Secure Sharing**: Users generate access codes to share records with providers
6. **Provider Access**: Healthcare providers use access codes to view shared records
7. **Audit Tracking**: All actions are logged for compliance and security monitoring

## External Dependencies

### Core Dependencies
- **@neondatabase/serverless**: PostgreSQL serverless database connection
- **drizzle-orm**: Type-safe database ORM with PostgreSQL dialect
- **express**: Web application framework
- **openai**: AI integration for document analysis and chat
- **multer**: File upload handling middleware
- **passport**: Authentication middleware for OpenID Connect

### UI Dependencies
- **@radix-ui/***: Comprehensive accessible UI component primitives
- **@tanstack/react-query**: Server state management and caching
- **tailwindcss**: Utility-first CSS framework
- **wouter**: Minimalist routing library for React

### Development Tools
- **vite**: Fast build tool and development server
- **typescript**: Type safety and enhanced developer experience
- **tsx**: TypeScript execution engine for Node.js

## Deployment Strategy

### Development Environment
- Uses Replit's Node.js 20 environment with PostgreSQL 16
- Runs on port 5000 with hot reloading via Vite
- Supports file watching and automatic restarts

### Production Build
- Frontend built with Vite to optimized static files
- Backend bundled with esbuild for Node.js execution
- Serves static files through Express in production
- Uses autoscale deployment target on port 80

### Environment Configuration
- Requires `DATABASE_URL` for PostgreSQL connection
- Needs `OPENAI_API_KEY` for AI functionality
- Uses `SESSION_SECRET` for session encryption
- Configured for Replit's domain and authentication system

## Security Considerations

### HIPAA Compliance
- Implements proper session management and authentication
- Uses encrypted database connections
- Maintains comprehensive audit logs
- Supports secure record sharing with access controls

### Data Protection
- Validates all file uploads for security
- Uses parameterized queries to prevent SQL injection
- Implements proper error handling without data leakage
- Stores sensitive data with appropriate encryption

### Access Control
- Role-based access system (patient/provider)
- Secure sharing with time-limited access codes
- Audit logging for all data access attempts
- Provider credential verification for access

## Recent Changes

**July 8, 2025 - AI Medical Research Feature Complete**
- Implemented comprehensive personalized AI medical research using digital twin as patient model
- Created intelligent research query system with 8 specialized categories (general health, diagnosis, treatment, prevention, risk assessment, clinical trials, drug interactions, lifestyle medicine)
- Built OpenAI GPT-4o integration for personalized medical research based on complete user health profile
- Added research history tracking with detailed findings, risk assessments, and actionable insights
- Created patient profile generation using medical records, digital twin data, and wearable device metrics
- Added new database schema (research_queries table) and API routes for research query management
- Integrated Medical Research into main navigation bar and added quick access from dashboard
- Research queries provide personalized insights, clinical trial eligibility, risk assessments, and evidence-based recommendations

**July 7, 2025 - Wearable Device Integration Complete**
- Implemented comprehensive wearable device synchronization with major platforms (Fitbit, Apple Health, Garmin, Samsung Health, Google Fit, Polar, Withings, Oura, WHOOP)
- Built OAuth 2.0 authentication flows for secure device data access across multiple platforms
- Created real-time and scheduled synchronization of health metrics (steps, heart rate, sleep, weight, blood pressure, etc.)
- Developed automatic digital twin updates with wearable data for enhanced health modeling
- Added comprehensive device management interface with connection monitoring and sync logs
- Implemented encrypted token storage and automatic refresh for continuous data sync
- Built configurable data type selection and sync frequency settings per device

**July 7, 2025 - EHR/EMR Integration System Complete**
- Implemented comprehensive EHR integration supporting major systems (Epic, Cerner, Allscripts, athenahealth, etc.)
- Built OAuth 2.0 / SMART on FHIR authentication flow for secure healthcare data access
- Created FHIR R4 resource processing and mapping to NestaWallet medical records
- Added real-time synchronization capabilities with incremental updates
- Implemented encrypted token storage and refresh token management
- Built comprehensive EHR connection management interface with sync logs and monitoring
- Added support for custom FHIR endpoints and facility-specific configurations

**July 7, 2025 - Digital Twin Feature Complete**
- Added AI-powered digital twin functionality with comprehensive health modeling
- Implemented GPT-4o integration for health analysis and predictive insights
- Created interactive dashboard with health metrics, risk predictions, and personalized recommendations
- Built real-time health score calculation based on medical records and FHIR data
- Added trend analysis and health progression tracking
- Integrated digital twin updates with EHR synchronization for automatic health model updates

**June 27, 2025 - Complete Rebranding to NestaWallet**
- Successfully rebranded entire application from NestaBox to NestaWallet
- Updated all frontend components, pages, and user-facing text
- Modified backend services, API documentation, and infrastructure configurations
- Updated Kubernetes deployments, Helm charts, and CI/CD pipeline references
- Ensured consistent branding across all enterprise features and compliance systems
- Maintained full functionality while updating 100+ files across the codebase

**June 25, 2025 - Production-Grade Enterprise Architecture Complete**
- Implemented multi-region, self-healing cloud infrastructure with IaC
- Added comprehensive security compliance (HIPAA, SOC 2, HITRUST, TEFCA)
- Built WebAuthn hardware key authentication for passwordless security
- Created verifiable credentials system with W3C DID integration
- Developed provider copilot with AI-powered clinical decision support
- Implemented API marketplace with revenue flywheel capabilities
- Added dynamic consent marketplace for patient-controlled data sharing
- Built edge AI summaries with on-device processing for privacy
- Created comprehensive feature flag system with gradual rollouts
- Implemented zero-downtime deployments with automated SBOM and security gates

**June 24, 2025 - AI Screening Reminders Complete**
- Added AI-powered screening test reminders based on patient age and health history
- Implemented personalized recommendations following USPSTF and ACS guidelines
- Created intelligent analysis of existing medical records to determine completed screenings
- Built comprehensive reminder system for due and upcoming preventive care tests
- Integrated screening reminders prominently on dashboard for immediate visibility

**June 24, 2025 - Hospital Discharge Integration Complete**
- Created seamless digital discharge record system to replace paper copies
- Implemented secure discharge link generation for hospital staff
- Built hospital connection management with EHR integration support
- Added comprehensive discharge record tracking with AI analysis
- Created public hospital portal for secure record submission
- Integrated with major hospital systems (Epic, Cerner, HL7 FHIR)

**June 24, 2025 - Pharmacy Integration Complete**
- Added real-time pharmacy connection system supporting all major chains (CVS, Walgreens, Rite Aid, etc.)
- Implemented medication tracking with prescribed vs filled comparison
- Created comprehensive medication fill history with dates, quantities, and costs
- Added pharmacy sync functionality for automatic updates
- Built medication management interface with full CRUD operations

**June 24, 2025 - Demo Functionality Complete**
- Added comprehensive demo mode with sample medical records
- Created interactive demo guide with step-by-step walkthrough
- Implemented demo data setup and cleanup functionality
- Added demo access codes for provider portal testing
- Enhanced demo banner with guided tour capabilities

**June 24, 2025 - Initial Setup**
- Built complete HIPAA-compliant medical records platform
- Implemented AI-powered document analysis and chat assistant
- Created secure sharing system with access codes
- Developed provider portal with advanced analysis tools

## User Preferences

Preferred communication style: Simple, everyday language.