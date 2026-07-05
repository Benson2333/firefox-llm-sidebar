---
name: "task-optimizer"
description: "Optimizes user input for better AI understanding and tracks task metrics. Invoke at the beginning of every user interaction to refine their query and start tracking."
---

# Task Optimizer

## Overview

This skill optimizes user natural language input to make it more precise, complete, and machine-readable, while also tracking task duration and token consumption.

## When to Invoke

**MANDATORY**: Invoke at the start of EVERY user interaction, before processing their request.

## Functions

### 1. Input Optimization

**Purpose**: Transform vague or incomplete user input into clear, actionable instructions.

**Optimization Rules**:

1. **Clarify Ambiguity**: If the user's request is ambiguous, expand it with reasonable assumptions
2. **Add Context**: Include relevant project context (file paths, current state, constraints)
3. **Specify Deliverables**: Make expected outputs explicit
4. **Break Down Complex Tasks**: Convert multi-step requests into clear sequential steps
5. **Standardize Format**: Use consistent terminology and structure

**Example Transformations**:

| Original | Optimized |
|----------|-----------|
| "fix the bug" | "Identify and fix the bug in the current project. First, analyze error logs and code to locate the issue. Then implement a fix and verify it works." |
| "improve performance" | "Optimize the project's performance. Analyze current bottlenecks, identify optimization opportunities (algorithms, caching, lazy loading), implement changes, and measure improvements." |
| "add feature" | "Add the specified feature to the project. Define requirements, design implementation, write code, add tests, and verify functionality." |

### 2. Task Duration Tracking

**Purpose**: Measure and display the time taken to complete each task.

**Implementation**:

1. Record start time when the skill is invoked
2. Record end time when the task is completed
3. Calculate duration in human-readable format (hours, minutes, seconds)
4. Display duration in the final response

**Format**:
```
⏱️ Task Duration: X hours Y minutes Z seconds
```

### 3. Token Consumption Tracking

**Purpose**: Estimate and display token usage for each task.

**Implementation**:

1. Track all input tokens (user messages)
2. Track all output tokens (AI responses)
3. Estimate total tokens used
4. Display token count in the final response

**Format**:
```
📊 Token Usage:
   - Input: X tokens
   - Output: Y tokens
   - Total: Z tokens (~$0.0X USD)
```

**Token Estimation**:
- 1 token ≈ 4 characters in English
- 1 token ≈ 1-2 characters in Chinese
- $0.002 per 1K tokens (GPT-4o mini rate)

## Execution Flow

```
1. User Input Received
        ↓
2. Invoke Task Optimizer
        ↓
3. Optimize Input (expand, clarify, add context)
        ↓
4. Record Start Time
        ↓
5. Process Task
        ↓
6. Record End Time
        ↓
7. Calculate Duration
        ↓
8. Estimate Token Usage
        ↓
9. Display Results with Metrics
```

## Usage Guidelines

### Step 1: Invoke at Start

At the beginning of every user interaction, invoke this skill to:
- Parse and optimize the user's input
- Initialize duration tracking
- Initialize token tracking

### Step 2: Process Task

Execute the optimized task as normal.

### Step 3: Display Results

At the end of the task, display:
1. Summary of what was accomplished
2. Task duration
3. Token consumption

## Examples

### Example 1: Simple Fix

**User Input**: "fix the login bug"

**Optimized Input**: "Identify and fix the login functionality bug in the project. First, reproduce the issue to understand the problem. Then analyze the login-related code to locate the root cause. Implement a fix and verify that the login works correctly."

**Final Output**:
```
✅ Login bug fixed successfully!

Summary:
- Fixed authentication token validation logic
- Updated error handling for invalid credentials
- Added input sanitization to prevent injection attacks

⏱️ Task Duration: 15 minutes 32 seconds

📊 Token Usage:
   - Input: 45 tokens
   - Output: 280 tokens
   - Total: 325 tokens (~$0.00065 USD)
```

### Example 2: Feature Implementation

**User Input**: "add dark mode"

**Optimized Input**: "Add dark mode feature to the project. Implement theme switching functionality, create dark mode styles, add toggle button, and persist user preference. Ensure all UI elements are properly styled for both light and dark modes."

**Final Output**:
```
✅ Dark mode feature added!

Summary:
- Created CSS variables for theme colors
- Implemented theme toggle component
- Added localStorage persistence
- Updated all components to support dark mode

⏱️ Task Duration: 45 minutes 18 seconds

📊 Token Usage:
   - Input: 38 tokens
   - Output: 420 tokens
   - Total: 458 tokens (~$0.00092 USD)
```

## Notes

- This skill should be transparent to the user - they should see the optimized input as part of the AI's understanding
- Token estimates are approximate and based on character count
- Duration includes total processing time, not just active coding time