#!/usr/bin/env python3
"""
Sample Python job for PyJob scheduler
This script demonstrates how to create a Python job that can be scheduled.
"""

import os
import sys
import json
from datetime import datetime

def main():
    """Main function that will be executed by the scheduler."""
    
    # Get environment variables
    api_url = os.getenv('API_URL', 'https://httpbin.org/json')
    debug = os.getenv('DEBUG', 'false').lower() == 'true'
    
    if debug:
        print(f"Debug mode enabled")
        print(f"Python version: {sys.version}")
        print(f"Current working directory: {os.getcwd()}")
        print(f"Environment variables: {dict(os.environ)}")
    
    try:
        # Simulate some work
        print(f"Starting job execution at {datetime.now().isoformat()}")
        
        # Example: Make an API call (if requests is available)
        try:
            import requests
            response = requests.get(api_url, timeout=10)
            if response.status_code == 200:
                data = response.json()
                print(f"API call successful: {json.dumps(data, indent=2)}")
            else:
                print(f"API call failed with status: {response.status_code}")
        except ImportError:
            print("requests library not available, skipping API call")
        except Exception as e:
            print(f"API call failed: {str(e)}")
        
        # Example: Process some data
        numbers = [1, 2, 3, 4, 5]
        squared = [x**2 for x in numbers]
        print(f"Processed numbers: {numbers} -> {squared}")
        
        # Example: Write to log (this will be captured by the scheduler)
        print("Job completed successfully!")
        
        return 0
        
    except Exception as e:
        print(f"Job failed with error: {str(e)}", file=sys.stderr)
        return 1

if __name__ == "__main__":
    exit_code = main()
    sys.exit(exit_code)
