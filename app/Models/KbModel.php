<?php

declare(strict_types=1);

namespace App\Models;

use CodeIgniter\Model;

class KbModel extends Model
{
    protected $table         = 'kb_articles';
    protected $primaryKey    = 'id';
    protected $returnType    = 'array';
    protected $useTimestamps = true;
    protected $allowedFields = ['title','category','excerpt','body','is_published','views','helpful_yes','helpful_no'];
}
