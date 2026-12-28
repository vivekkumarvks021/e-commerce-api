# E-Commerce API

![Node.js](https://img.shields.io/badge/Node.js-Runtime-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-CommonJS-F7DF1E?logo=javascript&logoColor=black)
![MongoDB](https://img.shields.io/badge/MongoDB-Database-47A248?logo=mongodb&logoColor=white)
![Mongoose](https://img.shields.io/badge/Mongoose-ODM-880000)
![JWT](https://img.shields.io/badge/JWT-Authentication-000000?logo=jsonwebtokens&logoColor=white)

A modular REST API for an e-commerce platform, built with Node.js, Express 5 and MongoDB. It powers customer authentication, product catalogue, persistent carts, checkout, inventory tracking, order fulfillment, COD payments and admin analytics.

The backend emphasizes transactional stock management, idempotent order placement, ownership-aware access control and separation of HTTP handling from business logic.

> **Companion frontend:** E-Commerce Web (Angular, NgRx and Angular Material).  
> **Project status:** Active development. COD is implemented; shipment updates and collection confirmation are handled manually by administrators.

<!-- Add the actual GitHub URL of the frontend repository here. -->

## Table of Contents

- [Features](#features)
- [Technology Stack](#technology-stack)
- [Backend Architecture](#backend-architecture)
- [Data Model Overview](#data-model-overview)
- [Business Workflows](#business-workflows)
- [REST API Reference](#rest-api-reference)
- [Authentication and Error Handling](#authentication-and-error-handling)
- [Getting Started](#getting-started)
- [Validation Scenarios](#validation-scenarios)
- [Roadmap](#roadmap)
- [Author](#author)

## Features

- JWT authentication, bcrypt password hashing and role-based authorization.
- Customer profile management and current-password verification for password changes.
- Customer-owned saved address books with default address selection and a maximum of 10 addresses.
- Product and category management, initial stock, image uploads and product activation/deactivation.
- Persistent cart API with product existence and availability checks.
- Checkout validation against current prices, cart contents and database stock.
- Transactional order placement, stock deductions, stock ledger records and cart clearing.
- Checkout request IDs and request hashes for duplicate-request protection.
- Transactional inventory restoration for eligible order cancellations.
- Stock increases/decreases with reason codes and idempotent adjustment request IDs.
- Stock history with pagination and audit information.
- Order history, ownership checks, administrative order filters and status transitions.
- Shipment records with courier name, tracking number, estimated delivery date and delivery timestamp.
- Separate, concurrency-aware confirmation of collected COD payments.
- Admin analytics for order totals, confirmed revenue, pending collection, inventory and recent orders.
- Schema validation, centralized error handling and consistent API responses.

## Technology Stack

| Area                 | Technology                                                          |
| -------------------- | ------------------------------------------------------------------- |
| Runtime              | Node.js                                                             |
| Framework            | Express 5                                                           |
| Language             | JavaScript (CommonJS)                                               |
| Database             | MongoDB Atlas                                                       |
| ODM                  | Mongoose                                                            |
| Authentication       | JWT (HS256)                                                         |
| Password hashing     | bcrypt                                                              |
| Validation           | Yup and Mongoose schema constraints                                 |
| Image upload         | Multer, local file storage                                          |
| Business consistency | MongoDB transactions, conditional atomic updates and unique indexes |
| Configuration        | dotenv, CORS                                                        |

## Backend Architecture

Requests pass through authentication, authorization and validation middleware before reaching controllers. Controllers delegate business logic to services, which use Mongoose models to access persistent data.

```mermaid
flowchart LR
    A["Angular client"] --> B["Express router"]
    B --> C["Auth / RBAC / validation"]
    C --> D["Controller"]
    D --> E["Service layer"]
    E --> F["Mongoose models"]
    F --> G[("MongoDB")]
    E --> H["Image storage"]
    D --> I["JSON response"]
```

### Project Structure

```text
src/
├── config/
├── constants/
│   ├── inventory.constants.js
│   └── order.constants.js
├── controllers/
├── middlewares/
├── models/
│   ├── user.model.js
│   ├── product.model.js
│   ├── category.model.js
│   ├── cart.model.js
│   ├── order.model.js
│   ├── stockLedger.model.js
│   └── address.model.js
├── routes/
├── services/
│   ├── auth.service.js
│   ├── user.service.js
│   ├── product.service.js
│   ├── category.service.js
│   ├── inventory.service.js
│   ├── cart.service.js
│   ├── order.service.js
│   ├── address.service.js
│   ├── dashboard.service.js
│   └── imageStorage.service.js
├── utils/
├── validators/
└── server.js
```

This is a representative structure of the implemented modules; order-placement logic and shared helpers may be organized into additional files.

| Layer       | Responsibility                                                        |
| ----------- | --------------------------------------------------------------------- |
| Routes      | Endpoint registration and middleware composition                      |
| Middleware  | Authentication, authorization, validation, upload handling and errors |
| Controllers | HTTP requests and responses                                           |
| Services    | Business rules, transactions and orchestration                        |
| Models      | Schema definitions, constraints and indexes                           |
| Constants   | Order statuses, stock movement types and shared domain values         |
| Utilities   | Pagination, price conversion, request hashing and response mapping    |

## Data Model Overview

| Model       | Purpose                                                                                                |
| ----------- | ------------------------------------------------------------------------------------------------------ |
| User        | Identity, hashed credentials, contact information and user role                                        |
| Product     | Catalogue data, image path, stock quantity and active status                                           |
| Category    | Product categorization                                                                                 |
| Cart        | Customer-owned product IDs and requested quantities                                                    |
| Order       | Immutable-at-placement product and price snapshots, shipping address, statuses and payment information |
| StockLedger | Append-only stock movement history with quantity change, before/after values, reference and actor      |
| Address     | Customer address book, address types and default address reference                                     |

Orders store historical product and shipping information separately from mutable catalogue and address records. Ordered items and totals use integer values in paise instead of floating-point monetary arithmetic.

## Business Workflows

### 1. Transactional Checkout

A cart does not reserve stock. Inventory is deducted only when a COD order is successfully placed.

```mermaid
flowchart TD
    A["POST /orders"] --> B["Check customer and checkout request ID"]
    B --> C{"Existing matching request?"}
    C -->|Yes| D["Return existing order"]
    C -->|No| E["Validate cart snapshot and expected total"]
    E --> F["Check active products and available stock"]
    F --> G{"Valid?"}
    G -->|No| H["Return conflict; no partial order"]
    G -->|Yes| I["MongoDB transaction"]
    I --> J["Conditionally deduct quantities"]
    J --> K["Write stock ledger movements"]
    K --> L["Create order snapshot and clear cart"]
    L --> M["Commit and return order"]
```

Core safeguards:

- The backend reads product prices and stock rather than trusting frontend values.
- The expected cart snapshot and expected total are compared with the current database state.
- Conditional stock updates guard against negative inventory during concurrent purchases.
- Order creation, stock movements and cart clearing are performed within a transaction.
- Checkout request IDs and hashes protect against retrying an order with changed request data or deducting stock twice.

### 2. Inventory and Stock Ledger

`Product.stockQuantity` represents the current inventory. Stock changes are tracked in `StockLedger`.

| Movement Type      | Quantity Change      | Purpose                               |
| ------------------ | -------------------- | ------------------------------------- |
| `INITIAL_STOCK`    | Positive             | Initial product inventory             |
| `ADMIN_ADJUSTMENT` | Positive or negative | Restock or inventory correction       |
| `ORDER_PLACED`     | Negative             | Deduct purchased quantity             |
| `ORDER_CANCELLED`  | Positive             | Restore eligible cancelled quantities |

Administrative adjustments require an adjustment request ID, a non-zero signed quantity and a supported reason. Reasons include `RESTOCK`, `DAMAGED`, `EXPIRED`, `LOST` and `CORRECTION`.

Example stock adjustment:

```json
{
  "adjustmentRequestId": "550e8400-e29b-41d4-a716-446655440000",
  "adjustment": 50,
  "reason": "RESTOCK"
}
```

The inventory service coordinates the stock update and movement record in the same transaction. Unique reference constraints and existing-movement checks support safe retries. Ledger entries include the reference, actor, timestamp, quantity change and before/after stock values.

### 3. Order Lifecycle

```mermaid
flowchart LR
    A["PLACED"] --> B["CONFIRMED"]
    B --> C["PROCESSING"]
    B -->|When processing is skipped| D["SHIPPED"]
    C --> D
    D --> E["OUT_FOR_DELIVERY"]
    E --> F["DELIVERED"]
    A --> G["CANCELLED"]
    B --> G
    C --> G
```

The Processing stage is supported where enabled. The server validates allowed transitions, and cancellation is subject to status, ownership and payment rules.

- Administrators enter shipment details when shipping an order.
- Customers can view the recorded status history and courier tracking link when available.
- Shipping progression is managed manually; no courier API integration is required.
- Eligible cancellations restore inventory and record the corresponding movement.
- Terminal order statuses do not permit arbitrary further status changes.

### 4. COD Payment and Analytics

Orders start with a pending payment status. After delivery and collection, an authorized admin can confirm payment. A conditional update prevents repeating the confirmation, and the confirmation time and actor are recorded.

Dashboard revenue is derived from delivered orders whose payment status is paid. Daily revenue uses the payment confirmation date with the `Asia/Kolkata` timezone. Pending COD collection, status counts, inventory alerts and recent orders are exposed through admin analytics.

### 5. Saved Addresses

Users can manage their own saved addresses, set a default and choose Home, Work or Other. A maximum of 10 saved addresses is enforced. The first address becomes the default, and the application maintains a valid default selection when an address is removed.

Address-book mutations use concurrency-aware document updates. Orders retain a shipping address snapshot: changing a saved address does not modify a previously placed order.

## REST API Reference

Base URL for local development: `http://localhost:3000`.

Protected routes expect the `x-access-token` header.

### Authentication and Customer Account

| Method | Endpoint             | Access                   |
| ------ | -------------------- | ------------------------ |
| POST   | `/register`          | Public                   |
| POST   | `/login`             | Public                   |
| GET    | `/auth/me`           | Authenticated            |
| PATCH  | `/users/me`          | Self profile             |
| PATCH  | `/users/me/password` | Self password change     |
| GET    | `/users`             | Admin                    |
| GET    | `/users/:userId`     | Self or authorized admin |
| POST   | `/users`             | Admin                    |
| PUT    | `/users/:userId`     | Admin                    |
| DELETE | `/users/:userId`     | Admin                    |

### Saved Addresses

| Method | Endpoint                        | Description                     |
| ------ | ------------------------------- | ------------------------------- |
| GET    | `/addresses`                    | Get current user's address book |
| POST   | `/addresses`                    | Add address                     |
| PUT    | `/addresses/:addressId`         | Edit address                    |
| PATCH  | `/addresses/:addressId/default` | Set default address             |
| DELETE | `/addresses/:addressId`         | Remove address                  |

All address operations are scoped to the authenticated user.

### Products and Inventory

| Method | Endpoint                             | Description                                 |
| ------ | ------------------------------------ | ------------------------------------------- |
| GET    | `/products`                          | Browse products                             |
| GET    | `/products/:productId`               | Get product details                         |
| POST   | `/products`                          | Create product (admin; multipart/form-data) |
| PUT    | `/products/:productId`               | Update product (admin; multipart/form-data) |
| PATCH  | `/products/:productId/stock`         | Adjust inventory (admin)                    |
| GET    | `/products/:productId/stock-history` | View paginated ledger (admin)               |
| DELETE | `/products/:productId`               | Soft-deactivate product (admin)             |

The corresponding routers also provide category management and product reactivation. Refer to the latest route files for their exact endpoint paths.

### Cart and Orders

| Method | Endpoint                                 | Description                 |
| ------ | ---------------------------------------- | --------------------------- |
| GET    | `/carts/me`                              | Get personal cart           |
| PUT    | `/carts/me`                              | Synchronize personal cart   |
| POST   | `/orders`                                | Place COD order             |
| GET    | `/orders/me`                             | List my orders              |
| GET    | `/orders/:orderId`                       | Authorized order details    |
| PATCH  | `/orders/:orderId/cancel`                | Cancel eligible order       |
| GET    | `/orders/admin`                          | List orders (admin)         |
| PATCH  | `/orders/admin/:orderId/status`          | Update order status (admin) |
| PATCH  | `/orders/admin/:orderId/confirm-payment` | Confirm COD payment (admin) |

### Admin Analytics

| Method | Endpoint           | Description                 |
| ------ | ------------------ | --------------------------- |
| GET    | `/admin/dashboard` | Dashboard analytics (admin) |

## Authentication and Error Handling

- JWT signature and expiration validation, followed by server-side user lookup.
- Role-based middleware for administrative actions.
- Ownership checks for personal resources such as orders, carts and addresses.
- Password hashing with bcrypt; sensitive self-updates verify the current password.
- Yup request validation and Mongoose schema validation.
- Global error middleware with handling for invalid requests, duplicate keys, invalid tokens and database errors.
- Generic internal server error responses rather than exposing stack traces to clients.
- Image upload limits and allowed MIME type/signature checks for JPEG, PNG, WebP and AVIF.

Example error response:

```json
{
  "success": false,
  "message": "One or more products are unavailable."
}
```

Some domain conflicts also include a machine-readable error code and relevant conflict details.

## Getting Started

### Prerequisites

- Node.js and npm (use the version compatible with the project's package requirements).
- MongoDB Atlas or a local MongoDB replica set.
- Git.

> Transactional checkout and inventory workflows require MongoDB transaction support. Use a replica set or supported sharded deployment rather than a standalone MongoDB server.

### 1. Clone and install

Replace the placeholder with this backend repository's GitHub URL.

```bash
git clone <backend-repository-url> e-commerce-api
cd e-commerce-api
npm install
```

### 2. Configure environment variables

Create a `.env` file in the backend root.

```dotenv
PORT=3000
FRONTEND_URL=http://localhost:4200
JWT_SECRET=replace_with_a_strong_random_secret
JWT_EXPIRES_IN=1h
```

Set the MongoDB connection string using the environment variable expected by the project's database configuration (see `src/config/db.js` or the current database config). Use your own Atlas/replica-set URI.

Generate a random JWT secret:

```bash
openssl rand -hex 32
```

Make sure the database's unique indexes are created and any legacy documents have the expected inventory fields before running concurrent operations.

### 3. Run the API

```bash
npm run dev
```

API URL: [http://localhost:3000](http://localhost:3000).

Set the companion frontend's environment API URL to this address. Product images are served by the configured static image directory.

Provision an authorized admin account in the development database before testing admin-only operations.

### Production Considerations

- Use HTTPS, strong secrets and an explicit CORS origin.
- Configure persistent image storage, backups and database indexes.
- Apply appropriate authentication rate limits, logging and monitoring before public deployment.
- Keep credentials, JWT secrets, real customer records and `.env` files out of GitHub.

## Validation Scenarios

Recommended regression and integration-test scenarios:

| Scenario                                        | Expected behavior                                |
| ----------------------------------------------- | ------------------------------------------------ |
| Retried checkout request with identical payload | Return existing order without a second deduction |
| Same checkout request ID with changed payload   | Reject the conflicting request                   |
| Insufficient stock during checkout              | Reject without partial inventory changes         |
| Concurrent orders compete for the last units    | No negative inventory                            |
| Retried stock adjustment                        | Apply movement only once                         |
| Stock decrease below zero                       | Reject adjustment                                |
| Cancel eligible order                           | Restore inventory once                           |
| Confirm COD payment before delivery             | Reject payment confirmation                      |
| Attempt unauthorized order access               | Reject access                                    |
| First saved address                             | Assign default address                           |
| Deactivate product referenced by an order       | Preserve historical order details                |

## Roadmap

- [ ] Wishlist API
- [ ] Ratings and reviews
- [ ] Coupon and discount rules
- [ ] Invoice generation
- [ ] Returns and refunds
- [ ] Online payment integration, webhooks and reservation lifecycle
- [ ] Server-side catalogue search and pagination
- [ ] Automated unit and integration tests
- [ ] Production hardening, observability and CI/CD deployment

## Author

**Vivek Kumar** — Senior Frontend Developer

Angular · React · TypeScript · Node.js
