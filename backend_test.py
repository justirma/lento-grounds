#!/usr/bin/env python3
"""
Comprehensive Backend API Testing for Lento Coffee Grounds Tracker
Tests authentication, batches, packages, and stats endpoints
"""

import requests
import json
import subprocess
import time
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, Optional

# Configuration
BASE_URL = "https://lento-grounds.preview.emergentagent.com/api"
TEST_USER_EMAIL = f"test.user.{int(time.time())}@example.com"
TEST_USER_NAME = "Test User"

class BackendTester:
    def __init__(self):
        self.session_token = None
        self.user_id = None
        self.test_batch_id = None
        self.test_package_id = None
        self.results = {
            "auth": {"passed": 0, "failed": 0, "errors": []},
            "batches": {"passed": 0, "failed": 0, "errors": []},
            "packages": {"passed": 0, "failed": 0, "errors": []},
            "stats": {"passed": 0, "failed": 0, "errors": []},
            "error_handling": {"passed": 0, "failed": 0, "errors": []}
        }
    
    def log_result(self, category: str, test_name: str, success: bool, error: str = None):
        """Log test result"""
        if success:
            self.results[category]["passed"] += 1
            print(f"✅ {test_name}")
        else:
            self.results[category]["failed"] += 1
            self.results[category]["errors"].append(f"{test_name}: {error}")
            print(f"❌ {test_name}: {error}")
    
    def create_test_user_and_session(self) -> bool:
        """Create test user and session in MongoDB"""
        try:
            visitor_id = f"user_{int(time.time())}"
            session_token = f"test_session_{int(time.time())}"
            
            mongo_script = f"""
            use('test_database');
            db.users.insertOne({{
                user_id: '{visitor_id}',
                email: '{TEST_USER_EMAIL}',
                name: '{TEST_USER_NAME}',
                picture: 'https://via.placeholder.com/150',
                created_at: new Date()
            }});
            db.user_sessions.insertOne({{
                user_id: '{visitor_id}',
                session_token: '{session_token}',
                expires_at: new Date(Date.now() + 7*24*60*60*1000),
                created_at: new Date()
            }});
            """
            
            result = subprocess.run(
                ["mongosh", "--eval", mongo_script],
                capture_output=True,
                text=True
            )
            
            if result.returncode == 0:
                self.session_token = session_token
                self.user_id = visitor_id
                print(f"✅ Created test user: {visitor_id}")
                print(f"✅ Created session token: {session_token}")
                return True
            else:
                print(f"❌ Failed to create test user: {result.stderr}")
                return False
                
        except Exception as e:
            print(f"❌ Error creating test user: {e}")
            return False
    
    def get_headers(self, include_auth: bool = True) -> Dict[str, str]:
        """Get request headers"""
        headers = {"Content-Type": "application/json"}
        if include_auth and self.session_token:
            headers["Authorization"] = f"Bearer {self.session_token}"
        return headers
    
    def test_auth_endpoints(self):
        """Test authentication endpoints"""
        print("\n🔐 Testing Authentication Endpoints...")
        
        # Test GET /api/auth/me with valid token
        try:
            response = requests.get(f"{BASE_URL}/auth/me", headers=self.get_headers())
            if response.status_code == 200:
                data = response.json()
                if data.get("user_id") == self.user_id and data.get("email") == TEST_USER_EMAIL:
                    self.log_result("auth", "GET /auth/me with valid token", True)
                else:
                    self.log_result("auth", "GET /auth/me with valid token", False, "Invalid user data returned")
            else:
                self.log_result("auth", "GET /auth/me with valid token", False, f"Status: {response.status_code}")
        except Exception as e:
            self.log_result("auth", "GET /auth/me with valid token", False, str(e))
        
        # Test GET /api/auth/me without token (should fail)
        try:
            response = requests.get(f"{BASE_URL}/auth/me")
            if response.status_code == 401:
                self.log_result("auth", "GET /auth/me without token (401 expected)", True)
            else:
                self.log_result("auth", "GET /auth/me without token (401 expected)", False, f"Status: {response.status_code}")
        except Exception as e:
            self.log_result("auth", "GET /auth/me without token (401 expected)", False, str(e))
    
    def test_batches_crud(self):
        """Test batches CRUD operations"""
        print("\n📦 Testing Batches CRUD Operations...")
        
        # Test POST /api/batches - Create batch
        batch_data = {
            "pickup_date": datetime.now(timezone.utc).isoformat(),
            "coffee_shop": "Summit Coffee",
            "picked_up_by": "Test Picker",
            "weight_lbs": 25.5,
            "grounds_quality": "Good",
            "notes": "Test batch for API testing"
        }
        
        try:
            response = requests.post(f"{BASE_URL}/batches", 
                                   headers=self.get_headers(), 
                                   json=batch_data)
            if response.status_code == 200:
                data = response.json()
                if data.get("batch_id") and data.get("coffee_shop") == "Summit Coffee":
                    self.test_batch_id = data["batch_id"]
                    self.log_result("batches", "POST /batches - Create batch", True)
                else:
                    self.log_result("batches", "POST /batches - Create batch", False, "Invalid batch data returned")
            else:
                self.log_result("batches", "POST /batches - Create batch", False, f"Status: {response.status_code}, Response: {response.text}")
        except Exception as e:
            self.log_result("batches", "POST /batches - Create batch", False, str(e))
        
        # Test GET /api/batches - List all batches
        try:
            response = requests.get(f"{BASE_URL}/batches", headers=self.get_headers())
            if response.status_code == 200:
                data = response.json()
                if isinstance(data, list) and len(data) > 0:
                    self.log_result("batches", "GET /batches - List all batches", True)
                else:
                    self.log_result("batches", "GET /batches - List all batches", False, "No batches returned")
            else:
                self.log_result("batches", "GET /batches - List all batches", False, f"Status: {response.status_code}")
        except Exception as e:
            self.log_result("batches", "GET /batches - List all batches", False, str(e))
        
        # Test GET /api/batches with status filter
        try:
            response = requests.get(f"{BASE_URL}/batches?status=Picked%20Up", headers=self.get_headers())
            if response.status_code == 200:
                data = response.json()
                if isinstance(data, list):
                    self.log_result("batches", "GET /batches with status filter", True)
                else:
                    self.log_result("batches", "GET /batches with status filter", False, "Invalid response format")
            else:
                self.log_result("batches", "GET /batches with status filter", False, f"Status: {response.status_code}")
        except Exception as e:
            self.log_result("batches", "GET /batches with status filter", False, str(e))
        
        if self.test_batch_id:
            # Test GET /api/batches/{batch_id} - Get single batch
            try:
                response = requests.get(f"{BASE_URL}/batches/{self.test_batch_id}", headers=self.get_headers())
                if response.status_code == 200:
                    data = response.json()
                    if data.get("batch_id") == self.test_batch_id:
                        # Check computed fields
                        has_computed_fields = all(field in data for field in ["days_since_pickup"])
                        if has_computed_fields:
                            self.log_result("batches", "GET /batches/{id} - Get single batch with computed fields", True)
                        else:
                            self.log_result("batches", "GET /batches/{id} - Get single batch with computed fields", False, "Missing computed fields")
                    else:
                        self.log_result("batches", "GET /batches/{id} - Get single batch", False, "Wrong batch returned")
                else:
                    self.log_result("batches", "GET /batches/{id} - Get single batch", False, f"Status: {response.status_code}")
            except Exception as e:
                self.log_result("batches", "GET /batches/{id} - Get single batch", False, str(e))
            
            # Test PUT /api/batches/{batch_id} - Update batch
            update_data = {
                "status": "Ready to Package",
                "final_yield_lbs": 20.0,
                "ready_for_compost_date": datetime.now(timezone.utc).isoformat()
            }
            
            try:
                response = requests.put(f"{BASE_URL}/batches/{self.test_batch_id}", 
                                      headers=self.get_headers(), 
                                      json=update_data)
                if response.status_code == 200:
                    data = response.json()
                    if data.get("status") == "Ready to Package" and data.get("final_yield_lbs") == 20.0:
                        # Check if yield_rate is computed
                        if data.get("yield_rate"):
                            self.log_result("batches", "PUT /batches/{id} - Update batch with computed yield", True)
                        else:
                            self.log_result("batches", "PUT /batches/{id} - Update batch", True)
                    else:
                        self.log_result("batches", "PUT /batches/{id} - Update batch", False, "Update not reflected")
                else:
                    self.log_result("batches", "PUT /batches/{id} - Update batch", False, f"Status: {response.status_code}")
            except Exception as e:
                self.log_result("batches", "PUT /batches/{id} - Update batch", False, str(e))
            
            # Test POST /api/batches/{batch_id}/photos - Add photos
            photo_data = {
                "photos": ["data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/2wBDAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwA/8A"]
            }
            
            try:
                response = requests.post(f"{BASE_URL}/batches/{self.test_batch_id}/photos", 
                                       headers=self.get_headers(), 
                                       json=photo_data)
                if response.status_code == 200:
                    data = response.json()
                    if data.get("message") and "Photos added successfully" in data["message"]:
                        self.log_result("batches", "POST /batches/{id}/photos - Add photos", True)
                    else:
                        self.log_result("batches", "POST /batches/{id}/photos - Add photos", False, "Invalid response")
                else:
                    self.log_result("batches", "POST /batches/{id}/photos - Add photos", False, f"Status: {response.status_code}")
            except Exception as e:
                self.log_result("batches", "POST /batches/{id}/photos - Add photos", False, str(e))
    
    def test_packages_crud(self):
        """Test packages CRUD operations"""
        print("\n📋 Testing Packages CRUD Operations...")
        
        if not self.test_batch_id:
            self.log_result("packages", "Packages testing", False, "No test batch available")
            return
        
        # Test POST /api/packages - Create package
        package_data = {
            "batch_id": self.test_batch_id,
            "package_size": "2lb",
            "package_weight_lbs": 2.0,
            "price": 15.99
        }
        
        try:
            response = requests.post(f"{BASE_URL}/packages", 
                                   headers=self.get_headers(), 
                                   json=package_data)
            if response.status_code == 200:
                data = response.json()
                if data.get("package_id") and data.get("batch_id") == self.test_batch_id:
                    self.test_package_id = data["package_id"]
                    self.log_result("packages", "POST /packages - Create package", True)
                else:
                    self.log_result("packages", "POST /packages - Create package", False, "Invalid package data returned")
            else:
                self.log_result("packages", "POST /packages - Create package", False, f"Status: {response.status_code}, Response: {response.text}")
        except Exception as e:
            self.log_result("packages", "POST /packages - Create package", False, str(e))
        
        # Test GET /api/packages - List all packages
        try:
            response = requests.get(f"{BASE_URL}/packages", headers=self.get_headers())
            if response.status_code == 200:
                data = response.json()
                if isinstance(data, list) and len(data) > 0:
                    self.log_result("packages", "GET /packages - List all packages", True)
                else:
                    self.log_result("packages", "GET /packages - List all packages", False, "No packages returned")
            else:
                self.log_result("packages", "GET /packages - List all packages", False, f"Status: {response.status_code}")
        except Exception as e:
            self.log_result("packages", "GET /packages - List all packages", False, str(e))
        
        # Test GET /api/packages with status filter
        try:
            response = requests.get(f"{BASE_URL}/packages?status=Available", headers=self.get_headers())
            if response.status_code == 200:
                data = response.json()
                if isinstance(data, list):
                    self.log_result("packages", "GET /packages with status filter", True)
                else:
                    self.log_result("packages", "GET /packages with status filter", False, "Invalid response format")
            else:
                self.log_result("packages", "GET /packages with status filter", False, f"Status: {response.status_code}")
        except Exception as e:
            self.log_result("packages", "GET /packages with status filter", False, str(e))
        
        if self.test_package_id:
            # Test GET /api/packages/{package_id} - Get single package
            try:
                response = requests.get(f"{BASE_URL}/packages/{self.test_package_id}", headers=self.get_headers())
                if response.status_code == 200:
                    data = response.json()
                    if data.get("package_id") == self.test_package_id:
                        self.log_result("packages", "GET /packages/{id} - Get single package", True)
                    else:
                        self.log_result("packages", "GET /packages/{id} - Get single package", False, "Wrong package returned")
                else:
                    self.log_result("packages", "GET /packages/{id} - Get single package", False, f"Status: {response.status_code}")
            except Exception as e:
                self.log_result("packages", "GET /packages/{id} - Get single package", False, str(e))
            
            # Test PUT /api/packages/{package_id} - Update package
            update_data = {
                "status": "Sold",
                "price": 18.99
            }
            
            try:
                response = requests.put(f"{BASE_URL}/packages/{self.test_package_id}", 
                                      headers=self.get_headers(), 
                                      json=update_data)
                if response.status_code == 200:
                    data = response.json()
                    if data.get("status") == "Sold" and data.get("price") == 18.99:
                        self.log_result("packages", "PUT /packages/{id} - Update package", True)
                    else:
                        self.log_result("packages", "PUT /packages/{id} - Update package", False, "Update not reflected")
                else:
                    self.log_result("packages", "PUT /packages/{id} - Update package", False, f"Status: {response.status_code}")
            except Exception as e:
                self.log_result("packages", "PUT /packages/{id} - Update package", False, str(e))
    
    def test_stats_endpoints(self):
        """Test stats endpoints"""
        print("\n📊 Testing Stats Endpoints...")
        
        # Test GET /api/stats/overview
        try:
            response = requests.get(f"{BASE_URL}/stats/overview", headers=self.get_headers())
            if response.status_code == 200:
                data = response.json()
                required_fields = ["batches_this_month", "total_weight_this_month", "ready_to_package", "available_packages"]
                if all(field in data for field in required_fields):
                    self.log_result("stats", "GET /stats/overview - Dashboard stats", True)
                else:
                    self.log_result("stats", "GET /stats/overview - Dashboard stats", False, f"Missing fields. Got: {list(data.keys())}")
            else:
                self.log_result("stats", "GET /stats/overview - Dashboard stats", False, f"Status: {response.status_code}")
        except Exception as e:
            self.log_result("stats", "GET /stats/overview - Dashboard stats", False, str(e))
        
        # Test GET /api/stats/comparison - All batches
        try:
            response = requests.get(f"{BASE_URL}/stats/comparison", headers=self.get_headers())
            if response.status_code == 200:
                data = response.json()
                required_fields = ["coffee_shop", "total_batches", "average_yield_rate", "average_days_to_package", "quality_distribution"]
                if all(field in data for field in required_fields):
                    self.log_result("stats", "GET /stats/comparison - All batches", True)
                else:
                    self.log_result("stats", "GET /stats/comparison - All batches", False, f"Missing fields. Got: {list(data.keys())}")
            else:
                self.log_result("stats", "GET /stats/comparison - All batches", False, f"Status: {response.status_code}")
        except Exception as e:
            self.log_result("stats", "GET /stats/comparison - All batches", False, str(e))
        
        # Test GET /api/stats/comparison with coffee shop filter
        try:
            response = requests.get(f"{BASE_URL}/stats/comparison?coffee_shop=Summit%20Coffee", headers=self.get_headers())
            if response.status_code == 200:
                data = response.json()
                if data.get("coffee_shop") == "Summit Coffee":
                    self.log_result("stats", "GET /stats/comparison with shop filter", True)
                else:
                    self.log_result("stats", "GET /stats/comparison with shop filter", False, f"Wrong coffee shop: {data.get('coffee_shop')}")
            else:
                self.log_result("stats", "GET /stats/comparison with shop filter", False, f"Status: {response.status_code}")
        except Exception as e:
            self.log_result("stats", "GET /stats/comparison with shop filter", False, str(e))
    
    def test_error_cases(self):
        """Test error handling"""
        print("\n⚠️ Testing Error Cases...")
        
        # Test unauthorized requests
        try:
            response = requests.get(f"{BASE_URL}/batches")
            if response.status_code == 401:
                self.log_result("error_handling", "Unauthorized request returns 401", True)
            else:
                self.log_result("error_handling", "Unauthorized request returns 401", False, f"Status: {response.status_code}")
        except Exception as e:
            self.log_result("error_handling", "Unauthorized request returns 401", False, str(e))
        
        # Test invalid batch_id
        try:
            response = requests.get(f"{BASE_URL}/batches/invalid_batch_id", headers=self.get_headers())
            if response.status_code == 404:
                self.log_result("error_handling", "Invalid batch_id returns 404", True)
            else:
                self.log_result("error_handling", "Invalid batch_id returns 404", False, f"Status: {response.status_code}")
        except Exception as e:
            self.log_result("error_handling", "Invalid batch_id returns 404", False, str(e))
        
        # Test invalid package_id
        try:
            response = requests.get(f"{BASE_URL}/packages/invalid_package_id", headers=self.get_headers())
            if response.status_code == 404:
                self.log_result("error_handling", "Invalid package_id returns 404", True)
            else:
                self.log_result("error_handling", "Invalid package_id returns 404", False, f"Status: {response.status_code}")
        except Exception as e:
            self.log_result("error_handling", "Invalid package_id returns 404", False, str(e))
        
        # Test creating package with invalid batch_id
        try:
            invalid_package_data = {
                "batch_id": "invalid_batch_id",
                "package_size": "1lb",
                "package_weight_lbs": 1.0
            }
            response = requests.post(f"{BASE_URL}/packages", 
                                   headers=self.get_headers(), 
                                   json=invalid_package_data)
            if response.status_code == 404:
                self.log_result("error_handling", "Create package with invalid batch_id returns 404", True)
            else:
                self.log_result("error_handling", "Create package with invalid batch_id returns 404", False, f"Status: {response.status_code}")
        except Exception as e:
            self.log_result("error_handling", "Create package with invalid batch_id returns 404", False, str(e))
        
        # Test missing required fields
        try:
            incomplete_batch = {
                "coffee_shop": "Summit Coffee"
                # Missing required fields: pickup_date, weight_lbs
            }
            response = requests.post(f"{BASE_URL}/batches", 
                                   headers=self.get_headers(), 
                                   json=incomplete_batch)
            if response.status_code == 422:  # Validation error
                self.log_result("error_handling", "Missing required fields returns 422", True)
            else:
                self.log_result("error_handling", "Missing required fields returns 422", False, f"Status: {response.status_code}")
        except Exception as e:
            self.log_result("error_handling", "Missing required fields returns 422", False, str(e))
    
    def test_data_validation(self):
        """Test data validation and computed fields"""
        print("\n🔍 Testing Data Validation...")
        
        if self.test_batch_id:
            # Verify computed fields are present
            try:
                response = requests.get(f"{BASE_URL}/batches/{self.test_batch_id}", headers=self.get_headers())
                if response.status_code == 200:
                    data = response.json()
                    
                    # Check for computed fields
                    computed_fields = ["days_since_pickup"]
                    present_fields = [field for field in computed_fields if field in data and data[field] is not None]
                    
                    if present_fields:
                        self.log_result("batches", "Computed fields present in batch response", True)
                    else:
                        self.log_result("batches", "Computed fields present in batch response", False, f"Missing computed fields: {computed_fields}")
                    
                    # Check that _id is excluded
                    if "_id" not in data:
                        self.log_result("batches", "MongoDB _id field excluded from response", True)
                    else:
                        self.log_result("batches", "MongoDB _id field excluded from response", False, "_id field present in response")
                        
                else:
                    self.log_result("batches", "Data validation test", False, f"Could not retrieve batch: {response.status_code}")
            except Exception as e:
                self.log_result("batches", "Data validation test", False, str(e))
    
    def cleanup_test_data(self):
        """Clean up test data"""
        print("\n🧹 Cleaning up test data...")
        
        try:
            # Delete test packages first (due to foreign key relationship)
            if self.test_package_id:
                response = requests.delete(f"{BASE_URL}/packages/{self.test_package_id}", headers=self.get_headers())
                if response.status_code == 200:
                    print(f"✅ Deleted test package: {self.test_package_id}")
                else:
                    print(f"⚠️ Could not delete test package: {response.status_code}")
            
            # Delete test batch
            if self.test_batch_id:
                response = requests.delete(f"{BASE_URL}/batches/{self.test_batch_id}", headers=self.get_headers())
                if response.status_code == 200:
                    print(f"✅ Deleted test batch: {self.test_batch_id}")
                else:
                    print(f"⚠️ Could not delete test batch: {response.status_code}")
            
            # Clean up MongoDB test data
            mongo_script = f"""
            use('test_database');
            db.users.deleteMany({{email: /test\\.user\\./}});
            db.user_sessions.deleteMany({{session_token: /test_session/}});
            """
            
            result = subprocess.run(
                ["mongosh", "--eval", mongo_script],
                capture_output=True,
                text=True
            )
            
            if result.returncode == 0:
                print("✅ Cleaned up MongoDB test data")
            else:
                print(f"⚠️ Could not clean up MongoDB: {result.stderr}")
                
        except Exception as e:
            print(f"⚠️ Error during cleanup: {e}")
    
    def print_summary(self):
        """Print test summary"""
        print("\n" + "="*60)
        print("🧪 BACKEND API TEST SUMMARY")
        print("="*60)
        
        total_passed = 0
        total_failed = 0
        
        for category, results in self.results.items():
            passed = results["passed"]
            failed = results["failed"]
            total_passed += passed
            total_failed += failed
            
            status = "✅" if failed == 0 else "❌"
            print(f"{status} {category.upper()}: {passed} passed, {failed} failed")
            
            if results["errors"]:
                for error in results["errors"]:
                    print(f"   • {error}")
        
        print("-" * 60)
        print(f"TOTAL: {total_passed} passed, {total_failed} failed")
        
        if total_failed == 0:
            print("🎉 ALL TESTS PASSED!")
        else:
            print(f"⚠️ {total_failed} TESTS FAILED")
        
        return total_failed == 0
    
    def run_all_tests(self):
        """Run all backend tests"""
        print("🚀 Starting Lento Coffee Grounds Tracker Backend API Tests")
        print(f"🌐 Testing against: {BASE_URL}")
        
        # Step 1: Create test user and session
        if not self.create_test_user_and_session():
            print("❌ Failed to create test user. Cannot proceed with tests.")
            return False
        
        # Step 2: Test authentication
        self.test_auth_endpoints()
        
        # Step 3: Test batches CRUD
        self.test_batches_crud()
        
        # Step 4: Test packages CRUD
        self.test_packages_crud()
        
        # Step 5: Test stats endpoints
        self.test_stats_endpoints()
        
        # Step 6: Test error cases
        self.test_error_cases()
        
        # Step 7: Test data validation
        self.test_data_validation()
        
        # Step 8: Cleanup
        self.cleanup_test_data()
        
        # Step 9: Print summary
        return self.print_summary()

if __name__ == "__main__":
    tester = BackendTester()
    success = tester.run_all_tests()
    exit(0 if success else 1)