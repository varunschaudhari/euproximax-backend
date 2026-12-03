/**
 * Health Check Routes
 * Provides endpoints for monitoring application health and readiness
 */

const express = require('express')
const mongoose = require('mongoose')
const logger = require('../utils/logger')
const { getSchedulerStatus } = require('../utils/deadlineEngine')

const router = express.Router()

/**
 * GET /health/live
 * Liveness Probe - Check if the app is running
 * Used by container orchestration (Docker, Kubernetes) to determine if app is alive
 */
router.get('/live', (req, res) => {
  res.status(200).json({
    status: 'alive',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development',
  })
})

/**
 * GET /health/ready
 * Readiness Probe - Check if the app is ready to handle requests
 * Returns 503 if critical services (like DB) are unavailable
 */
router.get('/ready', async (req, res) => {
  const health = {
    status: 'ready',
    timestamp: new Date().toISOString(),
    services: {
      database: {
        status: 'unknown',
        responseTime: 0,
      },
    },
  }

  try {
    // Check MongoDB connection
    const startTime = Date.now()
    const isConnected = mongoose.connection.readyState === 1

    if (isConnected) {
      // Ping database to ensure it's actually responding
      await mongoose.connection.db.admin().ping()
      health.services.database.status = 'healthy'
      health.services.database.responseTime = Date.now() - startTime
    } else {
      health.services.database.status = 'unavailable'
      health.services.database.message = `Connection state: ${mongoose.connection.readyState}`
    }

    // Determine overall status
    const allHealthy = Object.values(health.services).every(
      (service) => service.status === 'healthy'
    )

    health.status = allHealthy ? 'ready' : 'degraded'

    const statusCode = allHealthy ? 200 : 503
    res.status(statusCode).json(health)
  } catch (error) {
    logger.error('Health check failed:', error)
    health.status = 'unhealthy'
    health.services.database.status = 'error'
    health.services.database.error = error.message
    res.status(503).json(health)
  }
})

/**
 * GET /health/startup
 * Startup Probe - Check if the app has completed initialization
 * Used to prevent premature traffic during startup
 */
router.get('/startup', (req, res) => {
  const isReady = mongoose.connection.readyState === 1

  const health = {
    status: isReady ? 'started' : 'starting',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  }

  const statusCode = isReady ? 200 : 503
  res.status(statusCode).json(health)
})

/**
 * GET /health/detailed
 * Detailed Health Report - Full system diagnostics
 * More verbose than other endpoints; useful for monitoring dashboards
 */
router.get('/detailed', async (req, res) => {
  const health = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: {
      heapUsed: Math.round(process.memoryUsage().heapUsed / 1024 / 1024) + ' MB',
      heapTotal: Math.round(process.memoryUsage().heapTotal / 1024 / 1024) + ' MB',
      external: Math.round(process.memoryUsage().external / 1024 / 1024) + ' MB',
    },
    environment: {
      nodeEnv: process.env.NODE_ENV || 'development',
      nodeVersion: process.version,
      platform: process.platform,
    },
    services: {
      database: {
        status: 'unknown',
        connectionState: mongoose.connection.readyState,
        connectionStateNames: {
          0: 'disconnected',
          1: 'connected',
          2: 'connecting',
          3: 'disconnecting',
        },
      },
      scheduler: getSchedulerStatus(),
    },
  }

  try {
    const isConnected = mongoose.connection.readyState === 1

    if (isConnected) {
      const startTime = Date.now()
      await mongoose.connection.db.admin().ping()
      health.services.database.status = 'healthy'
      health.services.database.responseTime = Date.now() - startTime + ' ms'
      health.services.database.host = mongoose.connection.host
      health.services.database.database = mongoose.connection.name
    } else {
      health.services.database.status = 'unavailable'
      health.status = 'degraded'
    }

    res.status(health.status === 'healthy' ? 200 : 503).json(health)
  } catch (error) {
    logger.error('Detailed health check failed:', error)
    health.status = 'unhealthy'
    health.services.database.status = 'error'
    health.services.database.error = error.message
    res.status(503).json(health)
  }
})

/**
 * GET /health
 * Alias for /health/ready (most common health check endpoint)
 */
router.get('/', (req, res) => {
  res.redirect(301, '/health/ready')
})

module.exports = router
