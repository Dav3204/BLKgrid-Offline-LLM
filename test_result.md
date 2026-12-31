#====================================================================================================
# START - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================

# THIS SECTION CONTAINS CRITICAL TESTING INSTRUCTIONS FOR BOTH AGENTS
# BOTH MAIN_AGENT AND TESTING_AGENT MUST PRESERVE THIS ENTIRE BLOCK

# Communication Protocol:
# If the `testing_agent` is available, main agent should delegate all testing tasks to it.
#
# You have access to a file called `test_result.md`. This file contains the complete testing state
# and history, and is the primary means of communication between main and the testing agent.
#
# Main and testing agents must follow this exact format to maintain testing data. 
# The testing data must be entered in yaml format Below is the data structure:
# 
## user_problem_statement: {problem_statement}
## backend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.py"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## frontend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.js"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## metadata:
##   created_by: "main_agent"
##   version: "1.0"
##   test_sequence: 0
##   run_ui: false
##
## test_plan:
##   current_focus:
##     - "Task name 1"
##     - "Task name 2"
##   stuck_tasks:
##     - "Task name with persistent issues"
##   test_all: false
##   test_priority: "high_first"  # or "sequential" or "stuck_first"
##
## agent_communication:
##     -agent: "main"  # or "testing" or "user"
##     -message: "Communication message between agents"

# Protocol Guidelines for Main agent
#
# 1. Update Test Result File Before Testing:
#    - Main agent must always update the `test_result.md` file before calling the testing agent
#    - Add implementation details to the status_history
#    - Set `needs_retesting` to true for tasks that need testing
#    - Update the `test_plan` section to guide testing priorities
#    - Add a message to `agent_communication` explaining what you've done
#
# 2. Incorporate User Feedback:
#    - When a user provides feedback that something is or isn't working, add this information to the relevant task's status_history
#    - Update the working status based on user feedback
#    - If a user reports an issue with a task that was marked as working, increment the stuck_count
#    - Whenever user reports issue in the app, if we have testing agent and task_result.md file so find the appropriate task for that and append in status_history of that task to contain the user concern and problem as well 
#
# 3. Track Stuck Tasks:
#    - Monitor which tasks have high stuck_count values or where you are fixing same issue again and again, analyze that when you read task_result.md
#    - For persistent issues, use websearch tool to find solutions
#    - Pay special attention to tasks in the stuck_tasks list
#    - When you fix an issue with a stuck task, don't reset the stuck_count until the testing agent confirms it's working
#
# 4. Provide Context to Testing Agent:
#    - When calling the testing agent, provide clear instructions about:
#      - Which tasks need testing (reference the test_plan)
#      - Any authentication details or configuration needed
#      - Specific test scenarios to focus on
#      - Any known issues or edge cases to verify
#
# 5. Call the testing agent with specific instructions referring to test_result.md
#
# IMPORTANT: Main agent must ALWAYS update test_result.md BEFORE calling the testing agent, as it relies on this file to understand what to test next.

#====================================================================================================
# END - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================



#====================================================================================================
# Testing Data - Main Agent and testing sub agent both should log testing data below this section
#====================================================================================================

# CURRENT CONTRACT OVERRIDE (BLKgrid): user now requires personal provider keys.
# CURRENT BROWSING BATCH: test approved free browser/search, saved website shortcuts,
# and explicit excerpt handoff. Read newest PRD/test_credentials sections. No Brave
# key supplied, no auto search API; no production mocks. Backend web_context is
# transient: validate inputs, isolate ownership, enrich provider history only,
# store user marker/source citations but NOT raw excerpt. Native WebView/GGUF
# execution unverified in preview. Scope tests to new feature + chat regression.
# Previous shared-key generation pass results are historical, not proof of BYOK.
# New key APIs, encrypted storage, missing-key lock, all gates, icon branding and
# typing login require testing. No personal real key is supplied; do not bypass
# gates with shared credentials. Managed storage currently401, preflight prevents
# billed generation while unavailable. Read latest /app/memory/PRD.md first.

user_problem_statement: "Continue Apple-style Private Intelligence mobile app, pending Google auth, Perplexity, image generation, imported GGUF model organisation and true offline native chat. User skipped Perplexity API key."
backend:
  - task: "Real cloud chat, generated images, ownership, managed auth, unavailable Sonar"
    implemented: true
    working: true
    file: "/app/backend/server.py"
    stuck_count: 0
    priority: high
    needs_retesting: false
    status_history:
      - working: NA
        agent: main
        comment: "Implemented provider-specific generation, real object storage, authenticated media, Google session exchange, validators and cross-user deletion protection. Sonar key skipped; expect explicit unavailable."
      - working: true
        agent: testing
        comment: "Iteration 2: 16/16 current-contract pytest cases pass on public preview, including REAL GPT chat, both Nano Banana variants, ownership/private media, validation, concurrent lease and logout. Initial cache-header test assertion adjusted for stricter ingress no-store. No backend product failures."
frontend:
  - task: "Apple UI, imports and local/cloud flows"
    implemented: true
    working: false
    file: "/app/frontend/app"
    stuck_count: 0
    priority: high
    needs_retesting: true
    status_history:
      - working: NA
        agent: main
        comment: "Rebuilt main screens and chat. Native GGUF library/import/runtime isolated from web; browser imports use IndexedDB, native execution has truthful blocked state. tsc/ESLint clean; login and models screenshot smoke passed."
      - working: false
        agent: testing
        comment: "Iteration 2: guest real chat/search/persistence and offline import validation/duplicates/live rename pass. STOPPED at RN empty-string-in-View Expo error overlay (chat line 31), blocking navigation. Offline Models reload calls /api/models and selects Cloud before hydration; chat model selection reverts on reopen without send. Detailed RCA and remaining unexecuted UI coverage in test_reports/iteration_2.json. No application fixes made."
metadata:
  created_by: main_agent
  version: '2.0'
  test_sequence: 2
  run_ui: true
browsing_feature:
  implemented: true
  working: NA
  needs_retesting: true
  priority: high
  files: ["frontend/app/browser.tsx", "frontend/src/browser", "frontend/src/chat/use-conversation.ts", "backend/web_context.py", "backend/server.py"]
  status_history:
    - agent: main
      working: NA
      comment: "Implemented free native browser search, private website sessions, encrypted account-scoped shortcuts, bounded reviewed excerpt sharing into local/cloud adapters. Web preview external-tab/manual-paste fallback. TypeScript/lints and 390px screenshot smoke pass. Need saved-link lifecycle, consent, URL validation, manual excerpt return-to-original-chat, removal, offline isolation, backend validation/transient storage/regenerate/source tests. No real AI key; test-unit stubs only, report native limitations honestly."
test_plan:
  current_focus:
    - "Cloud streamed reply and image generation real provider tests"
    - "Auth, ownership validation and protected media"
    - "File import/validation/rename/delete/persistence and offline-only mode"
    - "Phone UI light/dark, chat model selection, stop and errors"
  stuck_tasks: []
  test_all: true
  test_priority: high_first
agent_communication:
  - agent: main
    message: "Use current test_credentials.md; no reusable Google/Apple account. Do not consider browser GGUF runtime unavailability a bug. User requested compatible native offline models; need real device follow-up, no simulated remote fallback. Cloud legacy model IDs intentionally migrate to truthful GPT names."
  - agent: testing
    message: "P0 RN overlay must be fixed before further UI testing. Gate screen/query mounting during hydration, sync offline segment, persist model selection immediately. Backend 16/16 passes with real chat and both real image variants. Report iteration_2.json; native inference, real identity consent, and blocked UI flows remain unverified. Exact-ID test data cleanup completed."
  - agent: main
    message: "Fixed raw empty-string children, replaced sibling loading gate with hydrated RootNavigator and Stack.Protected, useCloudModels now requires authenticated !localOnly, so segments initialise after hydration. Added PATCH /conversations/:id/model and local save on selection with async modelSaving. Muted/warning contrast and segmented targets corrected. Need previously blocked UI coverage and new PATCH API checks. Also found repeated inherited Haiku provider errors in logs: replaced with documented claude-sonnet-4-6 labelled Claude Sonnet 4.6; must verify real Sonnet and Gemini text, no silent fallback."