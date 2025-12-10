<?php

use App\Models\User;
use App\Models\Post;
use App\Models\Comment;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class TestClass
{
    public function testMethod()
    {
        // 只使用了User和DB类
        $user = new User();
        $data = DB::table('users')->get();
        
        return $user;
    }
}
